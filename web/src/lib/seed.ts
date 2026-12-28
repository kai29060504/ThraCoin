import type { PGlite } from "@electric-sql/pglite";
import { BLOOD_GROUPS } from "./blood-groups.ts";

// Wallets are Hardhat's public test accounts 1 to 4, the same ones that
// contracts/scripts/local.ts registers on the local blockchain.
// Bags per blood group are in the order of BLOOD_GROUPS.
const HOSPITALS = [
  {
    name: "Demo City Hospital",
    city: "Demo City",
    wallet: "0x70997970c51812dc3a010c7d01b50e0d17dc79c8",
    bags: [9, 3, 7, 2, 5, 1, 12, 2],
  },
  {
    name: "Demo Lakeside Hospital",
    city: "Lakeside",
    wallet: "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc",
    bags: [6, 5, 8, 0, 3, 2, 7, 5],
  },
  {
    name: "Demo Hill Clinic",
    city: "Hilltown",
    wallet: "0x90f79bf6eb2c4f870365e785982e1f101e93b906",
    bags: [2, 1, 4, 1, 0, 0, 5, 1],
  },
];
const STORE = {
  name: "Demo Medical Store",
  city: "Demo City",
  wallet: "0x15d34aaf54267db7d7c367839aaf71a00a2c6a65",
};

/** Fills an empty database with made-up hospitals, donors and bags, and one store. */
export async function seedDemoData(db: PGlite): Promise<void> {
  // Demo bags from before lab tests were added. Only demo donations have no chain_id.
  await db.query(
    "update donations set test_status = 'passed' where chain_id is null and test_status = 'testing'",
  );
  await db.transaction(async (tx) => {
    const { rows } = await tx.query("select 1 from organizations limit 1");
    if (rows.length > 0) return;

    await tx.query(
      "insert into organizations (kind, name, city, wallet) values ('store', $1, $2, $3)",
      [STORE.name, STORE.city, STORE.wallet],
    );
    let n = 0;
    for (const hospital of HOSPITALS) {
      const added = await tx.query<{ id: number }>(
        `insert into organizations (kind, name, city, wallet, visit_days)
         values ('hospital', $1, $2, $3, '{1,2,3,4,5}') returning id`,
        [hospital.name, hospital.city, hospital.wallet],
      );
      for (const [i, count] of hospital.bags.entries()) {
        for (let bag = 0; bag < count; bag++) {
          n++;
          const donor = await tx.query<{ id: number }>(
            `insert into donors (wallet, name, sex, blood_group)
             values ($1, $2, $3, $4) returning id`,
            [
              `0xde30${n.toString(16).padStart(36, "0")}`,
              `Demo Donor ${n}`,
              n % 2 ? "male" : "female",
              BLOOD_GROUPS[i],
            ],
          );
          const daysAgo = n % 25;
          await tx.query(
            `insert into donations (hospital_id, donor_id, bag_number, donated_at, expires_on, test_status)
             values ($1, $2, $3, now() - $4::int * interval '1 day', current_date + 35 - $4::int,
                     'passed')`,
            [added.rows[0].id, donor.rows[0].id, `DEMO-${String(n).padStart(4, "0")}`, daysAgo],
          );
        }
      }
    }

    // Bags that were used in earlier months, for the ministry's charts. The first donors gave once
    // before. The others are women who gave in the last 120 days, so nobody gives too early.
    await tx.query(
      `insert into donors (wallet, name, sex, blood_group)
       select '0xde31' || lpad(to_hex(i), 36, '0'), 'Demo Donor ' || ($1::int + i), 'female',
         ($2::text[])[1 + i % 8]
       from generate_series(1, 80) as i`,
      [n, BLOOD_GROUPS],
    );
    await tx.query(
      `insert into donations (hospital_id, donor_id, bag_number, donated_at, expires_on, test_status,
         used_at, patient_id, patient_group, cross_matched)
       select (select id from organizations where kind = 'hospital' order by id offset past.n % 3 limit 1),
         past.id, 'DEMO-OLD-' || lpad(past.n::text, 4, '0'), now() - past.days * interval '1 day',
         current_date + 35 - past.days, 'passed', now() - (past.days - 5 - past.n % 15) * interval '1 day',
         'Demo patient', past.blood_group, true
       from (select id, blood_group, n, case when n > $1::int then 26 + n * 7 % 92 else 145 + n * 7 % 190 end as days
             from (select *, row_number() over (order by id)::int as n from donors) as numbered) as past`,
      [n],
    );
  });
}

// Name, type, price in THRA and quantity.
const PRODUCTS: [string, string, number, number][] = [
  ["Paracetamol 500 mg (10 tablets)", "Medicine", 2, 40],
  ["Oral rehydration salts", "Medicine", 1, 60],
  ["Digital thermometer", "Equipment", 8, 12],
  ["Blood pressure monitor", "Equipment", 40, 3],
  ["First aid kit", "Equipment", 10, 15],
  ["Face masks (box of 50)", "Hygiene", 3, 0],
];

/** Gives the demo store something to sell, unless any store already has items. */
export async function seedDemoProducts(db: PGlite): Promise<void> {
  await db.transaction(async (tx) => {
    const { rows } = await tx.query("select 1 from products limit 1");
    if (rows.length > 0) return;
    for (const [name, category, price, stock] of PRODUCTS) {
      await tx.query(
        `insert into products (store_id, name, category, price, stock)
         select id, $2, $3, $4, $5 from organizations where active and kind = 'store' and wallet = $1`,
        [STORE.wallet, name, category, price, stock],
      );
    }
  });
}
