import type { PGlite } from "@electric-sql/pglite";
import { InputError, plainDigits, required, wholeNumber } from "./input.ts";
import { THRACOIN_ADDRESS } from "./thracoin.ts";

export const CATEGORIES = ["Medicine", "Equipment", "Hygiene", "Other"] as const;
/** Fewer than this many left is shown as low. */
export const LOW_ITEMS = 5;

export type Product = {
  id: number;
  name: string;
  category: string;
  price: number;
  stock: number;
  /** All sales, including those in the shop without ThraCoin. */
  sold: number;
  soldInStore: number;
  /** The photo's version, or 0 without a photo. */
  photo: number;
};
export type ShopItem = Omit<Product, "sold" | "soldInStore"> & { store: string; city: string };
export type OrderStatus = "pending" | "paid" | "collected" | "cancelled" | "refunded";
export type Order = {
  id: number;
  item: string;
  quantity: number;
  total: number;
  /** The donor's shop code, so the store can tell its customers apart. */
  shopCode: string;
  status: OrderStatus;
  store: string;
  orderedOn: string;
  /** Paid here and not claimed yet. */
  refundable: boolean;
};
/** What is needed to find an order's payment on the blockchain. */
export type Payable = {
  id: number;
  status: OrderStatus;
  total: number;
  startBlock: number;
  saleId: string;
  donorWallet: string;
  storeWallet: string;
};
export type Payment = { txHash: string; logIndex: number };

export function stockLabel(stock: number): string {
  if (stock === 0) return "Out of stock";
  return stock < LOW_ITEMS ? `Low: ${stock} left` : `In stock: ${stock}`;
}

const MAX_PHOTO_BYTES = 600_000;
const MAX_STOCK = 999_999_999;

/** Checks the file's own first bytes, because its name and stated type can be wrong. */
function photoType(data: Uint8Array): string {
  const starts = (offset: number, text: string) =>
    [...text].every((char, i) => data[offset + i] === char.charCodeAt(0));
  if (data.length > MAX_PHOTO_BYTES) throw new InputError("This photo is too large.");
  if (starts(0, "\xff\xd8\xff")) return "image/jpeg";
  if (starts(0, "\x89PNG\r\n\x1a\n")) return "image/png";
  if (starts(0, "RIFF") && starts(8, "WEBP")) return "image/webp";
  throw new InputError("The photo must be a JPG, PNG or WebP picture.");
}

export async function getProductImage(
  db: PGlite,
  id: number,
): Promise<{ data: Uint8Array; type: string } | null> {
  const { rows } = await db.query<{ data: Uint8Array; type: string }>(
    "select image as data, image_type as type from products where id = $1 and image is not null",
    [id],
  );
  return rows[0] ?? null;
}

// --- Store ---

export async function addProduct(
  db: PGlite,
  storeId: number,
  input: { name: string; category: string; price: string; stock: string; photo?: Uint8Array },
): Promise<void> {
  const name = required(input.name, "Item name");
  if (!CATEGORIES.some((category) => category === input.category)) {
    throw new InputError("Choose a type.");
  }
  const price = wholeNumber(input.price, "Price");
  const stock = wholeNumber(input.stock, "Quantity");
  const type = input.photo ? photoType(input.photo) : null;
  const { rows } = await db.query(
    `insert into products
       (store_id, name, category, price, stock, image, image_type, image_version)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     on conflict (store_id, lower(name)) where active do nothing returning id`,
    [storeId, name, input.category, price, stock, input.photo ?? null, type, type ? 1 : 0],
  );
  if (rows.length === 0) throw new InputError("You already have an item with this name.");
}

/** Changes the price, and the photo if there is a new one. */
export async function editProduct(
  db: PGlite,
  storeId: number,
  id: number,
  input: { price: string; photo?: Uint8Array },
): Promise<void> {
  const price = wholeNumber(input.price, "Price");
  const type = input.photo ? photoType(input.photo) : null;
  const { rows } = await db.query(
    `update products set price = $3, image = coalesce($4, image),
       image_type = coalesce($5, image_type),
       image_version = image_version + (case when $5::text is null then 0 else 1 end)
     where id = $1 and store_id = $2 and active returning id`,
    [id, storeId, price, input.photo ?? null, type],
  );
  if (rows.length === 0) throw new InputError("This item was removed.");
}

export async function addStock(
  db: PGlite,
  storeId: number,
  id: number,
  quantity: number,
): Promise<void> {
  const { rows } = await db.query(
    `update products set stock = stock + $3::int
     where id = $1 and store_id = $2 and active and stock::bigint + $3::int <= $4::int returning id`,
    [id, storeId, quantity, MAX_STOCK],
  );
  if (rows.length === 0) throw new InputError("This item was removed, or the number is too large.");
}

/** Takes items out of stock. Purchases with ThraCoin do this by themselves. */
export async function takeStock(
  db: PGlite,
  storeId: number,
  id: number,
  quantity: number,
  reason: string,
): Promise<void> {
  if (reason !== "sold" && reason !== "other") throw new InputError("Choose a reason.");
  await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ stock: number }>(
      "select stock from products where id = $1 and store_id = $2 and active for update",
      [id, storeId],
    );
    if (!rows[0]) throw new InputError("This item was removed.");
    if (rows[0].stock < quantity) {
      throw new InputError(`You only have ${rows[0].stock} available.`);
    }
    await tx.query(
      "update products set stock = stock - $2, sold_in_store = sold_in_store + $3 where id = $1",
      [id, quantity, reason === "sold" ? quantity : 0],
    );
  });
}

export async function removeProduct(db: PGlite, storeId: number, id: number): Promise<void> {
  const { rows } = await db.query(
    "update products set active = false where id = $1 and store_id = $2 and active returning id",
    [id, storeId],
  );
  if (rows.length === 0) throw new InputError("This item was already removed.");
}

export async function listProducts(db: PGlite, storeId: number): Promise<Product[]> {
  const { rows } = await db.query<Product>(
    `select p.id, p.name, p.category, p.price, p.stock,
            p.image_version as photo, p.sold_in_store as "soldInStore",
            p.sold_in_store + coalesce((select sum(o.quantity) from orders o
                      where o.product_id = p.id and o.status in ('paid', 'collected')), 0)::int as sold
     from products p where p.store_id = $1 and p.active order by lower(p.name)`,
    [storeId],
  );
  return rows;
}

// --- Donor ---

export async function listShopItems(db: PGlite): Promise<ShopItem[]> {
  const { rows } = await db.query<ShopItem>(
    `select p.id, p.name, p.category, p.price, p.stock,
            p.image_version as photo, s.name as store, s.city
     from products p join organizations s on s.id = p.store_id and s.active
     where p.active order by lower(p.name), s.name`,
  );
  return rows;
}

/** The store starts a sale at the counter. The items are set aside until it is paid or cancelled. */
export async function startSale(
  db: PGlite,
  storeId: number,
  shopCode: string,
  productId: number,
  quantity: number,
  startBlock: number,
): Promise<number> {
  return db.transaction(async (tx) => {
    const donor = await tx.query<{ id: number }>("select id from donors where shop_code = $1", [
      plainDigits(shopCode).trim(),
    ]);
    if (!donor.rows[0]) throw new InputError("No donor has this shop code.");
    const { rows } = await tx.query<{
      name: string;
      price: number;
      stock: number;
    }>(
      `select p.name, p.price, p.stock
       from products p join organizations s on s.id = p.store_id and s.active
       where p.id = $1 and p.store_id = $2 and p.active for update of p`,
      [productId, storeId],
    );
    const product = rows[0];
    if (!product) throw new InputError("This item is no longer sold.");
    if (product.stock < quantity) {
      throw new InputError(
        product.stock === 0 ? "This item is out of stock." : `Only ${product.stock} left.`,
      );
    }
    const total = product.price * quantity;
    if (total > 999_999_999) throw new InputError("This order is too large.");
    await tx.query("update products set stock = stock - $2 where id = $1", [productId, quantity]);
    const order = await tx.query<{ id: number }>(
      `insert into orders (product_id, store_id, donor_id, item, quantity, total, start_block)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [productId, storeId, donor.rows[0].id, product.name, quantity, total, startBlock],
    );
    return order.rows[0].id;
  });
}

const ORDER = `o.id, o.item, o.quantity, o.total, d.shop_code as "shopCode", o.status, s.name as store,
  to_char(o.created_at, 'YYYY-MM-DD') as "orderedOn",
  o.status in ('paid', 'collected') and lower(o.contract) = '${THRACOIN_ADDRESS.toLowerCase()}'
    and not exists (select 1 from claims c where c.id = o.claim_id and c.sent_at is not null)
    as refundable`;

/** `party` limits the list to one donor or one store. */
export async function listOrders(
  db: PGlite,
  party: { donorId: number } | { storeId: number },
): Promise<Order[]> {
  const [column, id] =
    "donorId" in party ? ["donor_id", party.donorId] : ["store_id", party.storeId];
  const { rows } = await db.query<Order>(
    `select ${ORDER} from orders o join organizations s on s.id = o.store_id
       join donors d on d.id = o.donor_id
     where o.${column} = $1 and o.status <> 'cancelled' order by o.id desc limit 1000`,
    [id],
  );
  return rows;
}

/** Finds an order for its donor or its store. Anyone else gets an error. */
export async function getPayable(
  db: PGlite,
  id: number,
  party: { donorId: number } | { storeId: number },
): Promise<Payable> {
  const [column, partyId] =
    "donorId" in party ? ["donor_id", party.donorId] : ["store_id", party.storeId];
  const { rows } = await db.query<Payable>(
    `select o.id, o.status, o.total, o.start_block as "startBlock", o.sale_id as "saleId",
            d.wallet as "donorWallet", s.wallet as "storeWallet"
     from orders o join donors d on d.id = o.donor_id join organizations s on s.id = o.store_id
     where o.id = $1 and o.${column} = $2`,
    [id, partyId],
  );
  if (!rows[0]) throw new InputError("This order does not exist.");
  return rows[0];
}

/** Links the first unused payment to an order. Returns whether the order is now paid. */
export async function settleOrder(db: PGlite, id: number, payments: Payment[]): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { rows } = await tx.query<{ status: OrderStatus; product_id: number; quantity: number }>(
      "select status, product_id, quantity from orders where id = $1 for update",
      [id],
    );
    const order = rows[0];
    if (order.status === "paid" || order.status === "collected") return true;
    for (const { txHash, logIndex } of payments) {
      const used = await tx.query("select 1 from orders where tx_hash = $1 and log_index = $2", [
        txHash,
        logIndex,
      ]);
      if (used.rows.length > 0) continue;
      await tx.query(
        `update orders set status = 'paid', tx_hash = $2, log_index = $3, paid_at = now(),
           contract = $4 where id = $1`,
        [id, txHash, logIndex, THRACOIN_ADDRESS],
      );
      if (order.status === "cancelled") {
        // Cancelled while the payment was on its way: take the items out of stock again.
        await tx.query("update products set stock = greatest(stock - $2, 0) where id = $1", [
          order.product_id,
          order.quantity,
        ]);
      }
      return true;
    }
    return false;
  });
}

/** Only for unpaid orders. Check the blockchain for a payment first. */
export async function cancelOrder(db: PGlite, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ product_id: number; quantity: number }>(
      `update orders set status = 'cancelled' where id = $1 and status = 'pending'
       returning product_id, quantity`,
      [id],
    );
    if (!rows[0]) throw new InputError("This order can no longer be cancelled.");
    await tx.query("update products set stock = stock + $2 where id = $1", [
      rows[0].product_id,
      rows[0].quantity,
    ]);
  });
}

/** Records that the donor received what they paid for. */
export async function handOver(db: PGlite, storeId: number, id: number): Promise<void> {
  const { rows } = await db.query(
    `update orders set status = 'collected', collected_at = now()
     where id = $1 and store_id = $2 and status = 'paid' returning id`,
    [id, storeId],
  );
  if (rows.length === 0) throw new InputError("This order is not paid, or was already handed over.");
}

/** Refunds that a store started. The blockchain decides whether they were completed. */
export async function syncRefunds(
  db: PGlite,
  party: { donorId: number } | { storeId: number },
  isRefunded: (saleId: string) => Promise<boolean>,
): Promise<void> {
  const [column, id] =
    "donorId" in party ? ["donor_id", party.donorId] : ["store_id", party.storeId];
  const { rows } = await db.query<{ id: number; saleId: string }>(
    `select id, sale_id as "saleId" from orders
     where ${column} = $1 and status in ('paid', 'collected') and refund_restock is not null`,
    [id],
  );
  for (const order of rows) if (await isRefunded(order.saleId)) await finishRefund(db, order.id);
}

/** Checks that a sale can be refunded, and remembers what happens to its items. */
export async function startRefund(
  db: PGlite,
  storeId: number,
  id: number,
  restock: boolean,
): Promise<{ saleId: string; total: number }> {
  const { rows } = await db.query<{ saleId: string; total: number }>(
    `update orders o set refund_restock = $3
     where o.id = $1 and o.store_id = $2 and o.status in ('paid', 'collected')
       and lower(o.contract) = lower($4)
       and not exists (select 1 from claims c where c.id = o.claim_id and c.sent_at is not null)
     returning o.sale_id as "saleId", o.total`,
    [id, storeId, restock, THRACOIN_ADDRESS],
  );
  if (!rows[0]) throw new InputError("This sale is not paid, was already claimed, or was refunded.");
  return rows[0];
}

/** Only after the blockchain shows the refund. */
export async function finishRefund(db: PGlite, id: number): Promise<void> {
  await db.query(
    `with done as (
       update orders set status = 'refunded', claim_id = null
       where id = $1 and status in ('paid', 'collected') returning product_id, quantity, refund_restock
     )
     update products p set stock = p.stock + done.quantity from done
     where p.id = done.product_id and done.refund_restock`,
    [id],
  );
}
