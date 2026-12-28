import { createHmac } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { KNOWN } from "./deferrals.ts";
import { InputError } from "./input.ts";
import { IS_LOCAL_CHAIN } from "./thracoin.ts";

/**
 * Turns an ID card number into a code that is the same every time, but cannot be turned back
 * without DONOR_ID_KEY. The number itself is never stored or logged. A plain hash would not do:
 * ID numbers are short enough to try them all.
 */
export function donorIdCode(idNumber: string): string {
  const key = process.env.DONOR_ID_KEY || (IS_LOCAL_CHAIN ? "local-demo-only" : "");
  if (!key) {
    throw new InputError(
      "ID numbers are not set up. In the web folder, run: npm run setup:sepolia, then restart the app.",
    );
  }
  const text = idNumber.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (text.length < 5 || text.length > 30) throw new InputError("Enter the full ID card number.");
  return createHmac("sha256", key).update(text).digest("hex");
}

/** Staff type the number twice, because a typing mistake would look like another person. */
export function confirmedId(idNumber: string, again: string): string {
  if (donorIdCode(idNumber) !== donorIdCode(again)) {
    throw new InputError("The two ID numbers are not the same. Check the card.");
  }
  return idNumber;
}

/** Links an ID card to a donor whose row is already locked. One card fits only one donor. */
export async function claimId(
  tx: Pick<PGlite, "query">,
  donorId: number,
  idNumber: string,
  replace = false,
): Promise<void> {
  const code = donorIdCode(idNumber);
  const { rows } = await tx.query<{ id: number; wallet: string; id_code: string | null }>(
    "select id, wallet, id_code from donors where id = $1 or id_code = $2",
    [donorId, code],
  );
  const other = rows.find((row) => row.id !== donorId);
  if (other) {
    throw new InputError(
      `This ID card belongs to a donor with another wallet (${other.wallet.slice(0, 6)}…${other.wallet.slice(-4)}). One person can have only one.`,
    );
  }
  const own = rows.find((row) => row.id === donorId);
  if (own?.id_code === code) return;
  if (own?.id_code && !replace) {
    throw new InputError(
      "This ID card does not match this wallet's earlier record. Check the card and the wallet.",
    );
  }
  await tx.query("update donors set id_code = $2 where id = $1", [donorId, code]);
}

/** For a number that was typed wrongly before. Every change is recorded. */
export async function correctId(
  db: PGlite,
  hospitalId: number,
  donorId: number,
  idNumber: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ id_code: string | null }>(
      `select d.id_code from donors d where d.id = $2 and ${KNOWN}
         and exists (select 1 from organizations h where h.id = $1 and h.active) for update of d`,
      [hospitalId, donorId],
    );
    if (rows.length === 0) throw new InputError("Choose a donor of this hospital.");
    if (rows[0].id_code === donorIdCode(idNumber)) {
      throw new InputError("This is already the donor's ID card.");
    }
    await claimId(tx, donorId, idNumber, true);
    await tx.query("insert into id_corrections (donor_id, hospital_id) values ($1, $2)", [
      donorId,
      hospitalId,
    ]);
  });
}

/** For the ministry, which sees only the name of the person whose card it has checked. */
export async function findDonorById(
  db: PGlite,
  idNumber: string,
): Promise<{ id: number; name: string; wallet: string }> {
  const { rows } = await db.query<{ id: number; name: string; wallet: string }>(
    "select id, name, wallet from donors where id_code = $1",
    [donorIdCode(idNumber)],
  );
  if (!rows[0]) {
    throw new InputError("No donor has this ID card. A hospital that knows them can add it first.");
  }
  return rows[0];
}

/** Refuses a wallet that already belongs to someone. An empty registration does not count. */
async function checkNewWallet(db: Pick<PGlite, "query">, donorId: number, wallet: string) {
  const taken = await db.query(
    `select 1 from organizations where active and wallet = $1
     union all
     select 1 from donors d where d.wallet = $1 and (d.id = $2 or d.id_code is not null
       or exists (select 1 from donations x where x.donor_id = d.id)
       or exists (select 1 from orders x where x.donor_id = d.id)
       or exists (select 1 from deferrals x where x.donor_id = d.id)
       or exists (select 1 from group_corrections x where x.donor_id = d.id)
       or exists (select 1 from id_corrections x where x.donor_id = d.id))`,
    [wallet, donorId],
  );
  if (taken.rows.length > 0) throw new InputError("The new wallet is already in use.");
}

/** Run this before the blockchain step, which cannot be undone. */
export const canMoveDonor = checkNewWallet;

/** Gives a donor's records to their new wallet. The blockchain must have moved the coins already. */
export async function moveDonor(db: PGlite, donorId: number, wallet: string): Promise<void> {
  await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ wallet: string }>(
      "select wallet from donors where id = $1 for update",
      [donorId],
    );
    await checkNewWallet(tx, donorId, wallet);
    // They may have registered again before asking for help.
    await tx.query("delete from offers where donor_id = (select id from donors where wallet = $1)", [
      wallet,
    ]);
    await tx.query("delete from donors where wallet = $1", [wallet]);
    await tx.query("update donors set wallet = $2 where id = $1", [donorId, wallet]);
    await tx.query("update transactions set wallet = $2 where wallet = $1", [rows[0].wallet, wallet]);
    await tx.query("delete from sessions where wallet = $1", [rows[0].wallet]);
  });
}
