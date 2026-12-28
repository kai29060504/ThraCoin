import type { PGlite } from "@electric-sql/pglite";
import { InputError, required } from "./input.ts";
import { THRACOIN_ADDRESS } from "./thracoin.ts";

// Which sales a store's claim is for. The blockchain only knows the claim's amount.

export type ClaimedSale = {
  id: number;
  item: string;
  quantity: number;
  total: number;
  shopCode: string;
  paidOn: string;
  /** Null if the items were not handed over yet. Only claims made outside the form have those. */
  handedOverOn: string | null;
  saleId: string;
  txHash: string | null;
};
export type Statement = {
  /** The claim's number on the blockchain, or null before it is sent. */
  chainId: number | null;
  store: string;
  city: string;
  wallet: string;
  amount: number;
  createdOn: string;
  sales: ClaimedSale[];
};
type ChainClaim = { id: number; store: string; amount: number };

/** The most sales in one claim. The rest go in the next one. */
export const MAX_SALES = 200;
/** A sent claim can still reach the blockchain for 15 minutes. After this it no longer can. */
const WAIT = "interval '16 minutes'";

const DAY = (column: string) => `to_char(${column}, 'YYYY-MM-DD')`;
const SALE = `o.id, o.item, o.quantity, o.total, d.shop_code as "shopCode",
  ${DAY("coalesce(o.paid_at, o.created_at)")} as "paidOn",
  case when o.status = 'collected'
    then ${DAY("coalesce(o.collected_at, o.paid_at, o.created_at)")} end as "handedOverOn",
  o.sale_id as "saleId", o.tx_hash as "txHash"`;

/**
 * Sales that can be claimed: paid on this contract, handed over and in no sent claim. Sales in a
 * claim that was prepared but never sent still count.
 */
const CLAIMABLE = `o.store_id = $1 and o.status = 'collected' and lower(o.contract) = lower($2)
  and not exists (select 1 from claims c where c.id = o.claim_id and c.chain_id is not null)`;

/** Finds out, once, whether older sales were paid on this contract or on one before it. */
export async function checkOldSales(
  db: PGlite,
  isPaid: (saleId: string) => Promise<boolean>,
): Promise<void> {
  const { rows } = await db.query<{ id: number; saleId: string }>(
    `select id, sale_id as "saleId" from orders
     where contract is null and status in ('paid', 'collected')`,
  );
  for (const { id, saleId } of rows) {
    const contract = (await isPaid(saleId)) ? THRACOIN_ADDRESS : "older";
    await db.query("update orders set contract = $2 where id = $1", [id, contract]);
  }
}

export async function listClaimable(db: PGlite, storeId: number): Promise<ClaimedSale[]> {
  const { rows } = await db.query<ClaimedSale>(
    `select ${SALE} from orders o join donors d on d.id = o.donor_id
     where ${CLAIMABLE} order by o.id limit ${MAX_SALES}`,
    [storeId, THRACOIN_ADDRESS],
  );
  return rows;
}

/**
 * Fixes the list of sales for a store's next claim, and returns its amount.
 * Call linkClaims first, so that a claim that was sent is never prepared again.
 */
export async function prepareClaim(
  db: PGlite,
  storeId: number,
  lastChainClaim: number,
): Promise<number> {
  return db.transaction(async (tx) => {
    const open = await tx.query<{ id: number; busy: boolean }>(
      `select id, coalesce(sent_at > now() - ${WAIT}, false) as busy
       from claims where store_id = $1 and chain_id is null for update`,
      [storeId],
    );
    if (open.rows[0]?.busy) {
      throw new InputError("Your last claim is still being saved. Try again in a few minutes.");
    }
    if (open.rows[0]) {
      await tx.query("update orders set claim_id = null where claim_id = $1", [open.rows[0].id]);
      await tx.query("delete from claims where id = $1", [open.rows[0].id]);
    }
    const { rows } = await tx.query<{ id: number; total: number }>(
      `select o.id, o.total from orders o where ${CLAIMABLE} order by o.id limit ${MAX_SALES}`,
      [storeId, THRACOIN_ADDRESS],
    );
    if (rows.length === 0) throw new InputError("There are no sales to claim.");
    const amount = rows.reduce((sum, { total }) => sum + total, 0);
    const claim = await tx.query<{ id: number }>(
      `insert into claims (store_id, contract, amount, after_chain_id) values ($1, $2, $3, $4)
       returning id`,
      [storeId, THRACOIN_ADDRESS, amount, lastChainClaim],
    );
    await tx.query("update orders set claim_id = $1 where id = any($2::int[])", [
      claim.rows[0].id,
      rows.map(({ id }) => id),
    ]);
    return amount;
  });
}

/** Just before a claim goes to the blockchain. Refuses any amount without a list of sales. */
export async function startSendingClaim(
  db: PGlite,
  storeId: number,
  amount: number,
): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `update claims set sent_at = now()
     where store_id = $1 and amount = $2 and chain_id is null
       and (sent_at is null or sent_at < now() - ${WAIT}) returning id`,
    [storeId, amount],
  );
  if (!rows[0]) throw new InputError("Your sales changed. Reload this page and claim again.");
  return rows[0].id;
}

/** The claim certainly did not reach the blockchain, so the store can try again at once. */
export async function claimNotSent(db: PGlite, id: number): Promise<void> {
  await db.query("update claims set sent_at = null where id = $1 and chain_id is null", [id]);
}

/** Matches sent claims with the blockchain, which decides whether they exist. */
export async function linkClaims(db: PGlite, onChain: ChainClaim[]): Promise<void> {
  const { rows } = await db.query<{ id: number; wallet: string; amount: number; after: number }>(
    `select c.id, s.wallet, c.amount, c.after_chain_id as after
     from claims c join organizations s on s.id = c.store_id
     where c.chain_id is null and c.sent_at is not null and c.contract = $1`,
    [THRACOIN_ADDRESS],
  );
  for (const { id, wallet, amount, after } of rows) {
    const match = onChain.find(
      (claim) => claim.store === wallet && claim.amount === amount && claim.id > after,
    );
    if (!match) continue;
    await db.query(
      `update claims set chain_id = $2 where id = $1 and chain_id is null
         and not exists (select 1 from claims where contract = $3 and chain_id = $2)`,
      [id, match.id, THRACOIN_ADDRESS],
    );
  }
}

/**
 * Claims that did not come from the claim form: older ones, and those the contract opens when a
 * store is removed. They get the store's oldest unclaimed sales, but only if those add up exactly.
 */
export async function listOtherClaims(db: PGlite, onChain: ChainClaim[]): Promise<void> {
  const known = await countClaimedSales(db);
  for (const claim of onChain.filter(({ id }) => !known.has(id)).reverse()) {
    await db.transaction(async (tx) => {
      const { rows } = await tx.query<{ id: number; storeId: number; total: number; open: number | null; sent: boolean }>(
        `select o.id, o.store_id as "storeId", o.total, c.id as open, c.sent_at is not null as sent
         from orders o join organizations s on s.id = o.store_id
           left join claims c on c.store_id = o.store_id and c.chain_id is null
         where s.wallet = $1 and o.status in ('paid', 'collected') and o.contract = $2
           and not exists (select 1 from claims d where d.id = o.claim_id and d.chain_id is not null)
         order by o.id for update of o`,
        [claim.store, THRACOIN_ADDRESS],
      );
      // The store's own claim may still be on its way, with these same sales.
      if (rows.some(({ sent }) => sent)) return;
      let sum = 0;
      const last = rows.findIndex(({ total }) => (sum += total) >= claim.amount);
      if (last < 0 || sum !== claim.amount) return;

      const drafts = [...new Set(rows.flatMap(({ open }) => open ?? []))];
      await tx.query("update orders set claim_id = null where claim_id = any($1::int[])", [drafts]);
      await tx.query("delete from claims where id = any($1::int[])", [drafts]);
      const added = await tx.query<{ id: number }>(
        `insert into claims (store_id, contract, amount, after_chain_id, chain_id, sent_at)
         values ($1, $2, $3, $4, $5, now()) returning id`,
        [rows[last].storeId, THRACOIN_ADDRESS, claim.amount, claim.id - 1, claim.id],
      );
      await tx.query("update orders set claim_id = $1 where id = any($2::int[])", [
        added.rows[0].id,
        rows.slice(0, last + 1).map(({ id }) => id),
      ]);
    });
  }
}

/**
 * The store may claim the sales of a refused claim again. The refused claim remembers which sales
 * it was for, so that its PDF stays the same.
 */
export async function releaseRefused(db: PGlite, refused: number[]): Promise<void> {
  if (refused.length === 0) return;
  await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ id: number }>(
      `update claims c set refused_orders =
         (select coalesce(array_agg(o.id), '{}') from orders o where o.claim_id = c.id)
       where c.contract = $1 and c.chain_id = any($2::int[]) and c.refused_orders is null
       returning id`,
      [THRACOIN_ADDRESS, refused],
    );
    await tx.query("update orders set claim_id = null where claim_id = any($1::int[])", [
      rows.map(({ id }) => id),
    ]);
  });
}

/** Saved before the claim is refused on the blockchain, which decides whether it really is. */
export async function saveRefusalReason(db: PGlite, chainId: number, reason: string): Promise<void> {
  await db.query(
    `insert into claim_refusals (contract, chain_id, reason) values ($1, $2, $3)
     on conflict (contract, chain_id) do update set reason = excluded.reason`,
    [THRACOIN_ADDRESS, chainId, required(reason, "Reason", 300)],
  );
}

/** Reasons by claim number. Show one only if the blockchain says that the claim was refused. */
export async function refusalReasons(db: PGlite): Promise<Map<number, string>> {
  const { rows } = await db.query<{ id: number; reason: string }>(
    "select chain_id as id, reason from claim_refusals where contract = $1",
    [THRACOIN_ADDRESS],
  );
  return new Map(rows.map(({ id, reason }) => [id, reason]));
}

/** How many sales each claim on the blockchain has. A claim that is missing here has no list. */
export async function countClaimedSales(db: PGlite): Promise<Map<number, number>> {
  const { rows } = await db.query<{ id: number; sales: number }>(
    `select c.chain_id as id, count(o.id)::int as sales
     from claims c join orders o on o.claim_id = c.id or o.id = any(c.refused_orders)
     where c.contract = $1 and c.chain_id is not null group by c.id`,
    [THRACOIN_ADDRESS],
  );
  return new Map(rows.map(({ id, sales }) => [id, sales]));
}

/** What a sent claim is for. With `storeId`, only that store's own claims are found. */
export async function getStatement(
  db: PGlite,
  chainId: number,
  storeId?: number,
): Promise<Statement | null> {
  const { rows } = await db.query<Omit<Statement, "sales"> & { claimId: number }>(
    `select c.id as "claimId", c.chain_id as "chainId", s.name as store, s.city, s.wallet,
            c.amount, ${DAY("c.created_at")} as "createdOn"
     from claims c join organizations s on s.id = c.store_id
     where c.contract = $1 and c.chain_id = $2 and ($3::int is null or c.store_id = $3)`,
    [THRACOIN_ADDRESS, chainId, storeId ?? null],
  );
  if (!rows[0]) return null;
  const { claimId, ...claim } = rows[0];
  const sales = await db.query<ClaimedSale>(
    `select ${SALE} from orders o join donors d on d.id = o.donor_id
     where o.claim_id = $1
       or o.id = any((select refused_orders from claims where id = $1)::int[]) order by o.id`,
    [claimId],
  );
  return { ...claim, sales: sales.rows };
}
