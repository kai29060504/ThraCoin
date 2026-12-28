import { mkdirSync } from "node:fs";
import path from "node:path";
import { seedDemoData, seedDemoProducts } from "./seed.ts";
import { IS_LOCAL_CHAIN } from "./thracoin.ts";

export type Queries = {
  query<T = unknown>(text: string, values?: unknown[]): Promise<{ rows: T[] }>;
};
/** PGlite, which saves files on this computer, or an online Postgres database. */
export type Db = Queries & {
  exec(text: string): Promise<unknown>;
  /** Transactions run one after the other. Give those that wait for the internet their own `turn`. */
  transaction<T>(work: (tx: Queries) => Promise<T>, turn?: number): Promise<T>;
  close(): Promise<void>;
};

/**
 * Private data that must never go on the blockchain lives here.
 * One donation is one bag of blood, so both are stored in a single row.
 */
export const SCHEMA = `
  -- Hospitals and medical stores.
  create table if not exists organizations (
    id integer generated always as identity primary key,
    kind text not null check (kind in ('hospital', 'store')),
    name text not null,
    city text not null,
    wallet text not null,
    active boolean not null default true
  );
  create unique index if not exists organizations_active_name
    on organizations (kind, lower(name)) where active;
  create unique index if not exists organizations_active_wallet
    on organizations (wallet) where active;

  create table if not exists donors (
    id integer generated always as identity primary key,
    wallet text not null unique,
    name text not null,
    sex text not null check (sex in ('male', 'female')),
    blood_group text not null
      check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    city text,
    phone text
  );
  -- Where to send blood alerts. Null means the donor does not want emails.
  alter table donors add column if not exists email text;
  -- A keyed code of the donor's ID card number, see donor-id.ts. Never the number itself.
  -- Null until a hospital has checked the card.
  alter table donors add column if not exists id_code text;
  create unique index if not exists donors_id_code on donors (id_code);
  -- Six digits the donor shows at a store. Every donor has a different one, and a typing
  -- mistake is unlikely to match someone else.
  alter table donors add column if not exists shop_code text
    generated always as ((100000 + id::bigint * 387421 % 900000)::text) stored;

  -- A donor's wish to donate at a hospital. Removed once they have donated.
  create table if not exists offers (
    donor_id integer primary key references donors,
    hospital_id integer not null references organizations,
    created_at timestamptz not null default now()
  );

  -- A request to matching donors. It never says anything about the patient.
  -- From a hospital, blood_group is the patient's, and donors with any suitable group match.
  -- From the ministry (no hospital), it is the group that is short, and only that group matches.
  create table if not exists blood_requests (
    id integer generated always as identity primary key,
    hospital_id integer references organizations,
    blood_group text not null,
    bags integer check (bags > 0),
    urgency text not null check (urgency in ('now', 'today', 'week')),
    message text not null,
    created_at timestamptz not null default now(),
    closed boolean not null default false
  );
  alter table blood_requests alter column hospital_id drop not null;
  alter table blood_requests alter column bags drop not null;
  -- Set when the offer answers an alert.
  alter table offers add column if not exists request_id integer references blood_requests;

  -- When donors can visit. No days means that the hospital does not take bookings.
  -- Days are 0 (Sunday) to 6. Times are minutes after midnight, in the hospital's own time.
  alter table organizations add column if not exists visit_days integer[] not null default '{}';
  alter table organizations add column if not exists visit_from integer not null default 540;
  alter table organizations add column if not exists visit_to integer not null default 960;
  alter table organizations add column if not exists visit_places integer not null default 2;
  -- The time the donor booked, in the hospital's own time.
  alter table offers add column if not exists visit_at timestamp;

  create table if not exists donations (
    id integer generated always as identity primary key,
    -- Random ID for the blockchain. It reveals nothing about the donor.
    -- Null for made-up demo donations, which earn no coins.
    chain_id text unique,
    hospital_id integer not null references organizations,
    donor_id integer not null references donors,
    bag_number text not null,
    donated_at timestamptz not null default now(),
    expires_on date not null,
    used_at timestamptz,
    patient_id text,
    unique (hospital_id, bag_number),
    check ((used_at is null) = (patient_id is null))
  );
  -- Lab tests. Only a bag that passed is stock. Why a bag was rejected is never stored here,
  -- because it can be a donor's diagnosis. Bags from before this column still need a result.
  alter table donations add column if not exists test_status text not null default 'testing'
    check (test_status in ('testing', 'passed', 'rejected'));
  alter table donations add column if not exists tested_at timestamptz;
  -- Staff confirmed the health check. Its measurements stay in the hospital's own records.
  alter table donations add column if not exists health_checked boolean not null default false;
  -- What staff confirmed when a bag was used. Empty for bags used before this was asked.
  alter table donations add column if not exists patient_group text;
  alter table donations add column if not exists cross_matched boolean not null default false;

  -- The hospital that has the bag now. Null means the one that collected it (hospital_id), which
  -- always stays the source and sends the reward.
  alter table donations add column if not exists holder_id integer references organizations;
  -- The alert that brought the donor, so that the alert still counts them after they donated.
  alter table donations add column if not exists request_id integer references blood_requests;

  -- The donor said that this donation was not theirs. It then no longer counts for them.
  alter table donations add column if not exists disputed boolean not null default false;

  -- Bags sent from one hospital to another. A bag on the way is nobody's stock.
  create table if not exists transfers (
    id integer generated always as identity primary key,
    donation_id integer not null references donations,
    from_id integer not null references organizations,
    to_id integer not null references organizations,
    sent_at timestamptz not null default now(),
    ended_at timestamptz,
    result text check (result in ('arrived', 'damaged', 'cancelled')),
    check ((ended_at is null) = (result is null))
  );
  create unique index if not exists transfers_open on transfers (donation_id) where ended_at is null;

  -- Every correction of a tested blood group. Never changed or deleted.
  create table if not exists group_corrections (
    id integer generated always as identity primary key,
    donor_id integer not null references donors,
    hospital_id integer not null references organizations,
    old_group text not null,
    new_group text not null,
    reason text not null check (reason in ('typing', 'retest')),
    created_at timestamptz not null default now()
  );

  -- Who replaced a donor's ID card, and when. Never which number.
  create table if not exists id_corrections (
    id integer generated always as identity primary key,
    donor_id integer not null references donors,
    hospital_id integer not null references organizations,
    created_at timestamptz not null default now()
  );

  -- Donors that a hospital found unable to donate. The reason is never stored here.
  create table if not exists deferrals (
    id integer generated always as identity primary key,
    donor_id integer not null references donors,
    hospital_id integer not null references organizations,
    -- The first day the donor may give again. Null means permanent.
    until date,
    created_at timestamptz not null default now(),
    lifted_at timestamptz
  );

  -- What medical stores sell. "stock" is what is available: unpaid orders are already taken off.
  create table if not exists products (
    id integer generated always as identity primary key,
    store_id integer not null references organizations,
    name text not null,
    category text not null,
    price integer not null check (price > 0),
    stock integer not null check (stock >= 0),
    active boolean not null default true
  );
  create unique index if not exists products_active_name
    on products (store_id, lower(name)) where active;
  -- Sold over the counter, without ThraCoin.
  alter table products add column if not exists sold_in_store integer not null default 0;
  alter table products add column if not exists image bytea;
  alter table products add column if not exists image_type text;
  -- Goes up with every new photo. 0 means there is no photo.
  alter table products add column if not exists image_version integer not null default 0;

  create table if not exists orders (
    id integer generated always as identity primary key,
    product_id integer not null references products,
    store_id integer not null references organizations,
    donor_id integer not null references donors,
    -- Copied from the product, so later price changes do not alter past orders.
    item text not null,
    quantity integer not null check (quantity > 0),
    total integer not null check (total > 0),
    -- No longer used: donors now pay at the store.
    code text,
    -- Payments up to this block belong to earlier orders.
    start_block integer not null,
    status text not null default 'pending'
      check (status in ('pending', 'paid', 'collected', 'cancelled')),
    tx_hash text,
    log_index integer,
    created_at timestamptz not null default now(),
    unique (tx_hash, log_index)
  );
  alter table orders alter column code drop not null;
  -- Random ID for the blockchain, which accepts one payment for it.
  alter table orders add column if not exists sale_id text not null default
    ('0x' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
  create unique index if not exists orders_sale_id on orders (sale_id);
  -- Null for sales from before these columns.
  alter table orders add column if not exists paid_at timestamptz;
  alter table orders add column if not exists collected_at timestamptz;
  -- The contract that has the payment. Coins on an older contract cannot be claimed on a new one.
  alter table orders add column if not exists contract text;

  -- A store's claim, with the sales it is for. The blockchain has the claim itself.
  create table if not exists claims (
    id integer generated always as identity primary key,
    store_id integer not null references organizations,
    contract text not null,
    -- Its number on the blockchain. Null until it is found there.
    chain_id integer,
    -- The newest claim on the blockchain when this was prepared. Its own number is higher.
    after_chain_id integer not null,
    amount integer not null check (amount > 0),
    created_at timestamptz not null default now(),
    sent_at timestamptz,
    unique (contract, chain_id)
  );
  create unique index if not exists claims_open on claims (store_id) where chain_id is null;
  alter table orders add column if not exists claim_id integer references claims;
  -- Set when the ministry refused the claim: the sales it was for, which can be claimed again.
  alter table claims add column if not exists refused_orders integer[];
  create table if not exists claim_refusals (
    contract text not null,
    chain_id integer not null,
    reason text not null,
    primary key (contract, chain_id)
  );

  alter table orders drop constraint if exists orders_status_check;
  alter table orders add constraint orders_status_check
    check (status in ('pending', 'paid', 'collected', 'cancelled', 'refunded'));
  -- Set when the store starts a refund: whether the items go back in stock.
  alter table orders add column if not exists refund_restock boolean;

  -- Links to what each wallet did on the blockchain.
  create table if not exists transactions (
    hash text primary key,
    wallet text not null,
    title text not null,
    detail text not null,
    created_at timestamptz not null default now()
  );

  create table if not exists contact_messages (
    id integer generated always as identity primary key,
    name text not null,
    email text not null,
    message text not null,
    created_at timestamptz not null default now()
  );

  create table if not exists sign_ins (
    nonce text primary key,
    wallet text not null,
    message text not null,
    expires_at timestamptz not null
  );
  create table if not exists sessions (
    token_hash text primary key,
    wallet text not null,
    expires_at timestamptz not null
  );

  -- The last transaction the fee wallet sent. Its next one needs the next number.
  create table if not exists fee_wallet (
    wallet text primary key,
    nonce integer not null,
    sent_at timestamptz not null
  );
`;

export async function openDb(dir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = await PGlite.create(dir);
  await db.exec(SCHEMA);
  return db;
}

async function seed(db: Db): Promise<void> {
  if (!IS_LOCAL_CHAIN) return;
  await seedDemoData(db);
  await seedDemoProducts(db);
}

async function openAppDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { openPostgres } = await import("./postgres.ts");
    const db = await openPostgres(url, SCHEMA);
    await seed(db);
    return db;
  }
  // Files do not last there, so donors' data would disappear.
  if (process.env.VERCEL) throw new Error("Set DATABASE_URL to an online Postgres database.");
  const root = process.env.THRACOIN_DATA_DIR ?? ".data";
  const dir = path.resolve(/* turbopackIgnore: true */ process.cwd(), root, "db");
  mkdirSync(dir, { recursive: true });
  const db = await openDb(dir);
  await seed(db);
  return db;
}

// Kept on globalThis so that hot reloading does not open the same files twice.
const store = globalThis as typeof globalThis & { thraDb?: Promise<Db>; thraSchema?: string };

export function getDb(): Promise<Db> {
  if (store.thraDb && store.thraSchema !== SCHEMA) {
    // The tables changed while the development server was running.
    store.thraDb = store.thraDb.then(async (db) => {
      await db.exec(SCHEMA);
      await seed(db);
      return db;
    });
  }
  store.thraSchema = SCHEMA;
  store.thraDb ??= openAppDb().catch((error) => {
    store.thraDb = undefined;
    throw error;
  });
  return store.thraDb;
}
