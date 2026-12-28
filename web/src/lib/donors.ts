import type { PGlite } from "@electric-sql/pglite";
import { BLOOD_GROUPS, type BloodGroup } from "./blood-groups.ts";
import { hasWaitedLongEnough, nextDonationDate, type Sex } from "./eligibility.ts";
import { emailAddress, InputError, plainDigits, required } from "./input.ts";

export type Donor = {
  id: number;
  wallet: string;
  name: string;
  sex: Sex;
  bloodGroup: BloodGroup;
  city: string | null;
  phone: string | null;
  /** Where to send blood alerts. Null means no emails. */
  email: string | null;
  shopCode: string;
};
/** What a hospital sees. The email address is only for alerts, so it is left out. */
export type Offer = Omit<Donor, "email"> & { answeredAlert: boolean; visitAt: string | null };
/** `until` is the first day the donor may give again, or null if that is never. */
export type Deferral = { until: string | null; hospital: string };
export type OwnDonation = {
  id: number;
  chainId: string | null;
  hospital: string;
  donatedOn: string;
  used: boolean;
  disputed: boolean;
};

const COLUMNS = `donors.id, donors.wallet, donors.name, donors.sex,
  donors.blood_group as "bloodGroup", donors.city, donors.phone, donors.shop_code as "shopCode"`;

const VISIT = `to_char(offers.visit_at, 'YYYY-MM-DD HH24:MI')`;

export function parseSex(value: string): Sex {
  if (value !== "male" && value !== "female") throw new InputError("Choose a sex.");
  return value;
}

export function parseBloodGroup(value: string): BloodGroup {
  const group = BLOOD_GROUPS.find((known) => known === value);
  if (!group) throw new InputError("Choose a blood group.");
  return group;
}

export async function findDonor(db: PGlite, wallet: string): Promise<Donor | null> {
  const { rows } = await db.query<Donor>(
    `select ${COLUMNS}, donors.email from donors where wallet = $1`,
    [wallet],
  );
  return rows[0] ?? null;
}

function parseContact(input: { city: string; phone: string; email: string }) {
  const city = required(input.city, "City");
  const phone = required(plainDigits(input.phone), "Phone number", 20);
  if (!/^\+?[\d\s()-]{7,20}$/.test(phone)) throw new InputError("Enter a valid phone number.");
  return { city, phone, email: input.email.trim() ? emailAddress(input.email) : null };
}

/** `wallet` must come from a signed-in session, so nobody can register someone else's. */
export async function registerDonor(
  db: PGlite,
  wallet: string,
  input: {
    name: string;
    sex: string;
    bloodGroup: string;
    city: string;
    phone: string;
    email: string;
    agreed: boolean;
  },
): Promise<void> {
  const name = required(input.name, "Name");
  const sex = parseSex(input.sex);
  const bloodGroup = parseBloodGroup(input.bloodGroup);
  const { city, phone, email } = parseContact(input);
  if (!input.agreed) throw new InputError("Please confirm your age and agree to share your details.");

  await db.transaction(async (tx) => {
    const org = await tx.query("select 1 from organizations where active and wallet = $1", [wallet]);
    if (org.rows.length > 0) throw new InputError("This wallet belongs to a hospital or store.");
    const { rows } = await tx.query(
      `insert into donors (wallet, name, sex, blood_group, city, phone, email)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict (wallet) do nothing returning id`,
      [wallet, name, sex, bloodGroup, city, phone, email],
    );
    if (rows.length === 0) throw new InputError("This wallet is already registered.");
  });
}

/**
 * The donor's own changes. The blood group is fixed after the first donation, because it was
 * tested by then and labels the donor's bags. An empty `bloodGroup` leaves it as it is.
 */
export async function updateDonor(
  db: PGlite,
  donorId: number,
  input: { bloodGroup: string; city: string; phone: string; email: string },
): Promise<void> {
  const { city, phone, email } = parseContact(input);
  const wanted = input.bloodGroup ? parseBloodGroup(input.bloodGroup) : null;
  await db.transaction(async (tx) => {
    // Locked like recordDonation does, so a donation cannot be recorded in between.
    const { rows } = await tx.query<{ blood_group: BloodGroup; donated: boolean }>(
      `select blood_group, exists (select 1 from donations where donor_id = donors.id) as donated
       from donors where id = $1 for update`,
      [donorId],
    );
    const bloodGroup = wanted ?? rows[0].blood_group;
    if (rows[0].donated && bloodGroup !== rows[0].blood_group) {
      throw new InputError("A hospital has tested your blood group, so it can no longer be changed.");
    }
    await tx.query(
      "update donors set blood_group = $2, city = $3, phone = $4, email = $5 where id = $1",
      [donorId, bloodGroup, city, phone, email],
    );
  });
}

async function lastDonation(db: Pick<PGlite, "query">, donorId: number): Promise<Date | null> {
  const { rows } = await db.query<{ at: Date | null }>(
    "select max(donated_at) as at from donations where donor_id = $1 and not disputed",
    [donorId],
  );
  return rows[0].at;
}

/** The longest deferral that still applies, from any hospital. */
export async function currentDeferral(
  db: Pick<PGlite, "query">,
  donorId: number,
  now: Date = new Date(),
): Promise<Deferral | null> {
  const { rows } = await db.query<Deferral>(
    `select to_char(f.until, 'YYYY-MM-DD') as until, h.name as hospital
     from deferrals f join organizations h on h.id = f.hospital_id
     where f.donor_id = $1 and f.lifted_at is null and (f.until is null or f.until > $2::date)
     order by f.until desc nulls first limit 1`,
    [donorId, now.toISOString().slice(0, 10)],
  );
  return rows[0] ?? null;
}

/** Throws if a hospital deferred the donor, or if they gave blood too recently, at any hospital. */
export async function checkWait(
  db: Pick<PGlite, "query">,
  donor: { id: number; sex: Sex },
  now: Date,
): Promise<void> {
  const deferral = await currentDeferral(db, donor.id, now);
  if (deferral) {
    throw new InputError(
      deferral.until
        ? `A hospital recorded that this donor can't donate until ${deferral.until}.`
        : "A hospital recorded that this donor can't donate.",
    );
  }
  const last = await lastDonation(db, donor.id);
  if (hasWaitedLongEnough(donor.sex, last, now)) return;
  const next = nextDonationDate(donor.sex, last)!.toISOString().slice(0, 10);
  throw new InputError(`This donor must wait. The waiting period ends on ${next}.`);
}

/** The end of the donor's waiting period, or null if they can donate now. */
export async function waitingUntil(
  db: PGlite,
  donor: Donor,
  now: Date = new Date(),
): Promise<string | null> {
  const last = await lastDonation(db, donor.id);
  if (hasWaitedLongEnough(donor.sex, last, now)) return null;
  return nextDonationDate(donor.sex, last)!.toISOString().slice(0, 10);
}

/** Tells a hospital that the donor wants to come in. A newer offer replaces an older one. */
export async function offerDonation(
  db: PGlite,
  donor: Donor,
  hospitalId: number,
  now: Date = new Date(),
  requestId: number | null = null,
): Promise<void> {
  await db.transaction(async (tx) => {
    const hospital = await tx.query(
      "select 1 from organizations where id = $1 and kind = 'hospital' and active",
      [hospitalId],
    );
    if (hospital.rows.length === 0) throw new InputError("Choose a hospital.");
    await checkWait(tx, donor, now);
    await tx.query(
      `insert into offers (donor_id, hospital_id, request_id) values ($1, $2, $3)
       on conflict (donor_id) do update set hospital_id = excluded.hospital_id,
         request_id = excluded.request_id, created_at = now(),
         visit_at = case when offers.hospital_id = excluded.hospital_id then offers.visit_at end`,
      [donor.id, hospitalId, requestId],
    );
  });
}

/** The donor's open offer. `visitAt` is the time they booked, such as "2027-01-31 09:30". */
export async function ownOffer(
  db: PGlite,
  donorId: number,
): Promise<{ hospitalId: number; hospital: string; visitAt: string | null } | null> {
  const { rows } = await db.query<{ hospitalId: number; hospital: string; visitAt: string | null }>(
    `select o.id as "hospitalId", o.name as hospital, ${VISIT} as "visitAt" from offers join organizations o on o.id = offers.hospital_id
     where offers.donor_id = $1`,
    [donorId],
  );
  return rows[0] ?? null;
}

/** Donors who chose this hospital. Others' details are never shown to it. */
export async function listOffers(db: PGlite, hospitalId: number): Promise<Offer[]> {
  const { rows } = await db.query<Offer>(
    `select ${COLUMNS}, offers.request_id is not null as "answeredAlert", ${VISIT} as "visitAt"
     from offers join donors on donors.id = offers.donor_id
     where offers.hospital_id = $1 order by offers.visit_at nulls last, offers.created_at`,
    [hospitalId],
  );
  return rows;
}

/** For a donor who did not come. An alert they answered then looks for another donor. */
export async function removeOffer(db: PGlite, hospitalId: number, donorId: number): Promise<void> {
  const { rows } = await db.query(
    "delete from offers where donor_id = $1 and hospital_id = $2 returning donor_id",
    [donorId, hospitalId],
  );
  if (rows.length === 0) throw new InputError("This offer is already gone.");
}

/** Names the hospital that took the blood. Of its use, says only whether: never where or for whom. */
export async function listOwnDonations(db: PGlite, donorId: number): Promise<OwnDonation[]> {
  const { rows } = await db.query<OwnDonation>(
    `select d.id, d.chain_id as "chainId", h.name as hospital,
            to_char(d.donated_at, 'YYYY-MM-DD') as "donatedOn",
            d.used_at is not null as used, d.disputed
     from donations d join organizations h on h.id = d.hospital_id
     where d.donor_id = $1 order by d.donated_at desc`,
    [donorId],
  );
  return rows;
}

/** The donor's own donation that they have not disputed. Returns its ID on the blockchain. */
export async function ownDonation(
  db: PGlite,
  donorId: number,
  id: number,
): Promise<{ chainId: string | null }> {
  const { rows } = await db.query<{ chainId: string | null }>(
    `select chain_id as "chainId" from donations where id = $1 and donor_id = $2 and not disputed`,
    [id, donorId],
  );
  if (!rows[0]) throw new InputError("This donation is not in your list.");
  return rows[0];
}

/**
 * The donor says this was not them. The donation no longer counts for them, and because nobody
 * knows whose blood it is, an unused bag leaves the stock until the hospital has checked it.
 */
export async function disputeDonation(db: PGlite, donorId: number, id: number): Promise<void> {
  const { rows } = await db.query(
    `update donations set disputed = true,
            test_status = case when used_at is null and test_status = 'passed' then 'testing'
                               else test_status end
     where id = $1 and donor_id = $2 and not disputed returning id`,
    [id, donorId],
  );
  if (rows.length === 0) throw new InputError("This donation is not in your list.");
}
