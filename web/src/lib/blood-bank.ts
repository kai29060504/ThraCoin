import { randomBytes } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { emptyStock, type BloodGroup, type Stock } from "./blood-groups.ts";
import { checkWait, parseBloodGroup, parseSex } from "./donors.ts";
import type { Sex } from "./eligibility.ts";
import { InputError, required, walletAddress } from "./input.ts";
import { listOrganizations, type Organization } from "./organizations.ts";

export const MAX_SHELF_DAYS = 42;

export type HospitalStock = Organization & { stock: Stock };
export type Bag = {
  id: number;
  chainId: string | null;
  bagNumber: string;
  bloodGroup: BloodGroup;
  donorName: string;
  donatedOn: string;
  expiresOn: string;
  patientId: string | null;
  status: "available" | "expired" | "used";
};
export type Reward = { chainId: string; donorWallet: string };

// A bag can be used up to and including its expiry date.
const USABLE = "d.used_at is null and d.expires_on >= current_date";

/**
 * For the ministry: totals only, never donor or patient details.
 * With `daysAhead`, counts only the bags that will still be usable that many days from now.
 */
export async function listHospitalStock(db: PGlite, daysAhead = 0): Promise<HospitalStock[]> {
  const hospitals = await listOrganizations(db, "hospital");
  const counts = await db.query<{ hospital_id: number; blood_group: BloodGroup; bags: number }>(
    `select d.hospital_id, donors.blood_group, count(*)::int as bags
     from donations d join donors on donors.id = d.donor_id
     where ${USABLE} and d.expires_on >= current_date + $1::int
     group by d.hospital_id, donors.blood_group`,
    [daysAhead],
  );
  const byId = new Map(
    hospitals.map((hospital) => [hospital.id, { ...hospital, stock: emptyStock() }]),
  );
  for (const row of counts.rows) {
    const hospital = byId.get(row.hospital_id);
    if (hospital) hospital.stock[row.blood_group] = row.bags;
  }
  return [...byId.values()];
}

export async function listBags(db: PGlite, hospitalId: number): Promise<Bag[]> {
  const { rows } = await db.query<Bag>(
    `select d.id, d.chain_id as "chainId", d.bag_number as "bagNumber",
            donors.blood_group as "bloodGroup", donors.name as "donorName",
            to_char(d.donated_at, 'YYYY-MM-DD') as "donatedOn",
            to_char(d.expires_on, 'YYYY-MM-DD') as "expiresOn",
            d.patient_id as "patientId",
            case when d.used_at is not null then 'used'
                 when ${USABLE} then 'available'
                 else 'expired' end as status
     from donations d join donors on donors.id = d.donor_id
     where d.hospital_id = $1
     order by d.donated_at desc, d.id desc`,
    [hospitalId],
  );
  return rows;
}

export async function recordDonation(
  db: PGlite,
  hospitalId: number,
  input: {
    donorName: string;
    wallet: string;
    sex: string;
    bloodGroup: string;
    bagNumber: string;
    expiresOn: string;
  },
  now: Date = new Date(),
): Promise<Reward> {
  const name = required(input.donorName, "Donor name");
  const wallet = walletAddress(input.wallet);
  const bagNumber = required(input.bagNumber, "Bag number", 50);
  const sex = parseSex(input.sex);
  const bloodGroup = parseBloodGroup(input.bloodGroup);

  const today = Date.parse(now.toISOString().slice(0, 10));
  const expiry = /^\d{4}-\d{2}-\d{2}$/.test(input.expiresOn) ? Date.parse(input.expiresOn) : NaN;
  const shelfDays = (expiry - today) / (24 * 60 * 60 * 1000);
  if (!(shelfDays >= 1 && shelfDays <= MAX_SHELF_DAYS)) {
    throw new InputError(`Expiry date must be 1 to ${MAX_SHELF_DAYS} days from today.`);
  }

  const chainId = `0x${randomBytes(32).toString("hex")}`;
  await db.transaction(async (tx) => {
    const hospital = await tx.query(
      "select 1 from organizations where id = $1 and kind = 'hospital' and active",
      [hospitalId],
    );
    if (hospital.rows.length === 0) throw new InputError("This hospital is not active.");

    const org = await tx.query("select 1 from organizations where active and wallet = $1", [wallet]);
    if (org.rows.length > 0) throw new InputError("This wallet belongs to a hospital or store.");

    const sameBag = await tx.query(
      "select 1 from donations where hospital_id = $1 and bag_number = $2",
      [hospitalId, bagNumber],
    );
    if (sameBag.rows.length > 0) throw new InputError("This bag number is already recorded.");

    const known = await tx.query<{ id: number; sex: Sex; blood_group: string; donated: boolean }>(
      `select id, sex, blood_group,
              exists (select 1 from donations where donor_id = donors.id) as donated
       from donors where wallet = $1 for update`,
      [wallet],
    );
    let donor = known.rows[0];
    if (!donor) {
      const added = await tx.query<typeof donor>(
        `insert into donors (wallet, name, sex, blood_group) values ($1, $2, $3, $4)
         returning id, sex, blood_group, false as donated`,
        [wallet, name, sex, bloodGroup],
      );
      donor = added.rows[0];
    } else if (!donor.donated) {
      // Until the first donation, these are only what the donor typed when registering.
      await tx.query("update donors set sex = $2, blood_group = $3 where id = $1", [
        donor.id,
        sex,
        bloodGroup,
      ]);
    } else if (donor.blood_group !== bloodGroup || donor.sex !== sex) {
      throw new InputError(
        "Blood group or sex does not match this wallet's earlier record. Check both, and the wallet.",
      );
    }
    await checkWait(tx, { id: donor.id, sex }, now);

    await tx.query(
      `insert into donations (chain_id, hospital_id, donor_id, bag_number, donated_at, expires_on)
       values ($1, $2, $3, $4, $5, $6)`,
      [chainId, hospitalId, donor.id, bagNumber, now, input.expiresOn],
    );
    await tx.query("delete from offers where donor_id = $1", [donor.id]);
  });
  return { chainId, donorWallet: wallet };
}

/** What the blockchain needs to reward one of this hospital's donations. */
export async function getReward(
  db: PGlite,
  hospitalId: number,
  donationId: number,
): Promise<Reward> {
  const { rows } = await db.query<Reward>(
    `select d.chain_id as "chainId", donors.wallet as "donorWallet"
     from donations d join donors on donors.id = d.donor_id
     where d.id = $1 and d.hospital_id = $2 and d.chain_id is not null`,
    [donationId, hospitalId],
  );
  if (!rows[0]) throw new InputError("This donation has no reward to send.");
  return rows[0];
}

/** Links a bag to the hospital's own patient ID and takes it out of stock. */
export async function markBagUsed(
  db: PGlite,
  hospitalId: number,
  bagId: number,
  patientId: string,
): Promise<void> {
  const patient = required(patientId, "Patient ID", 50);
  const { rows } = await db.query(
    `update donations d set used_at = now(), patient_id = $3
     from organizations h
     where d.id = $1 and d.hospital_id = $2 and h.id = d.hospital_id and h.active and ${USABLE}
     returning d.id`,
    [bagId, hospitalId, patient],
  );
  if (rows.length === 0) throw new InputError("This bag is not available. It may be used or expired.");
}
