import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { seedDemoData, seedDemoProducts } from "./seed.ts";
import { IS_LOCAL_CHAIN } from "./thracoin.ts";

export type Db = PGlite;

/**
 * Private data that must never go on the blockchain lives here.
 * One donation is one bag of blood, so both are stored in a single row.
 */
const SCHEMA = `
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

  -- A hospital's request to matching donors. It never says anything about the patient.
  create table if not exists blood_requests (
    id integer generated always as identity primary key,
    hospital_id integer not null references organizations,
    blood_group text not null,
    bags integer not null check (bags > 0),
    urgency text not null check (urgency in ('now', 'today', 'week')),
    message text not null,
    created_at timestamptz not null default now(),
    closed boolean not null default false
  );
  -- Set when the offer answers an alert.
  alter table offers add column if not exists request_id integer references blood_requests;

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
`;

export async function openDb(dir?: string): Promise<Db> {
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
