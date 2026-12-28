import type { PGlite } from "@electric-sql/pglite";
import { listHospitalStock } from "./blood-bank.ts";
import {
  BLOOD_GROUPS,
  emptyStock,
  isUrgency,
  redCellDonors,
  type BloodGroup,
  type Stock,
  type Urgency,
} from "./blood-groups.ts";
import { currentDeferral, offerDonation, type Donor, waitingUntil } from "./donors.ts";
import { WAIT_DAYS } from "./eligibility.ts";
import { InputError, required } from "./input.ts";
import type { Organization } from "./organizations.ts";

/** How long an alert stays open, by how soon the blood is needed. */
export const ALERT_HOURS: Record<Urgency, number> = { now: 6, today: 24, week: 7 * 24 };
export const MAX_MESSAGE = 400;

export type Source = { name: string; city: string; bags: [BloodGroup, number][] };
export type Found = { own: Source | null; others: Source[]; donors: number };
export type SentAlert = {
  id: number;
  bloodGroup: BloodGroup;
  bags: number | null;
  urgency: Urgency;
  sentOn: string;
  replies: number;
  /** With this many replies, donors no longer see the alert. Null means no limit. */
  enough: number | null;
};
export type DonorAlert = {
  id: number;
  /** Null when the ministry sent it: the donor then chooses a hospital. */
  hospital: string | null;
  city: string | null;
  urgency: Urgency;
  message: string;
};

const OPEN = `not r.closed and r.created_at > now() - interval '1 hour' *
  case r.urgency when 'now' then ${ALERT_HOURS.now} when 'today' then ${ALERT_HOURS.today}
                 else ${ALERT_HOURS.week} end`;

/** Donors who answered and still plan to come, or already came. */
const REPLIES = `((select count(*) from offers o where o.request_id = r.id)
  + (select count(*) from donations x where x.request_id = r.id))::int`;
/** Half as many again as the bags needed, because some donors cannot give when they arrive. */
const ENOUGH = "ceil(r.bags * 1.5)::int";

export function parseUrgency(value: string): Urgency {
  if (!isUrgency(value)) throw new InputError("Choose how soon the blood is needed.");
  return value;
}

/** Donors with a phone number who are not deferred and have finished waiting. Needs WAIT_DAYS as $1 and $2. */
const READY = `d.phone is not null
  and not exists (
    select 1 from donations x where x.donor_id = d.id and not x.disputed
      and x.donated_at > now() - (case d.sex when 'female' then $1::int else $2::int end)
                                 * interval '24 hours')
  and not exists (
    select 1 from deferrals f where f.donor_id = d.id and f.lifted_at is null
      and (f.until is null or f.until > current_date))`;

/** How many registered donors in each blood group have finished waiting. Only counts are shared. */
export async function countReadyDonors(db: PGlite): Promise<Stock> {
  const { rows } = await db.query<{ blood_group: BloodGroup; count: number }>(
    `select d.blood_group, count(*)::int as count from donors d
     where ${READY} group by d.blood_group`,
    [WAIT_DAYS.female, WAIT_DAYS.male],
  );
  const ready = emptyStock();
  for (const row of rows) ready[row.blood_group] = row.count;
  return ready;
}

export async function findBlood(
  db: PGlite,
  hospital: Organization,
  patient: BloodGroup,
): Promise<Found> {
  const suitable = redCellDonors(patient);
  const sources = (await listHospitalStock(db))
    .map((h) => ({
      id: h.id,
      name: h.name,
      city: h.city,
      bags: suitable
        .filter((group) => h.stock[group] > 0)
        .map((group): [BloodGroup, number] => [group, h.stock[group]]),
    }))
    .filter((source) => source.bags.length > 0);
  const total = (source: Source) => source.bags.reduce((sum, [, count]) => sum + count, 0);
  const near = (source: Source) => Number(source.city.toLowerCase() === hospital.city.toLowerCase());
  const strip = ({ name, city, bags }: Source): Source => ({ name, city, bags });

  const ready = await countReadyDonors(db);
  const own = sources.find((source) => source.id === hospital.id);
  return {
    own: own ? strip(own) : null,
    // The same city first, then the most bags.
    others: sources
      .filter((source) => source.id !== hospital.id)
      .sort((x, y) => near(y) - near(x) || total(y) - total(x))
      .map(strip),
    donors: suitable.reduce((sum, group) => sum + ready[group], 0),
  };
}

/**
 * Email addresses of donors who asked for alerts and can answer this one now.
 * Only for sending: no hospital and not even the ministry may see them.
 */
export async function alertEmails(
  db: PGlite,
  hospitalId: number | null,
  bloodGroup: BloodGroup,
): Promise<string[]> {
  const { rows } = await db.query<{ email: string }>(
    `select distinct lower(d.email) as email from donors d
     where d.email is not null and d.blood_group = any($3) and ${READY}`,
    [
      WAIT_DAYS.female,
      WAIT_DAYS.male,
      hospitalId === null ? [bloodGroup] : redCellDonors(bloodGroup),
    ],
  );
  return rows.map((row) => row.email);
}

/** `hospitalId` is null for the ministry, here and below. */
export async function sendAlert(
  db: PGlite,
  hospitalId: number | null,
  input: { bloodGroup: BloodGroup; bags: number | null; urgency: Urgency; message: string },
): Promise<void> {
  const message = required(input.message, "Message", MAX_MESSAGE);
  if (input.bags !== null && input.bags > 50) throw new InputError("Bags needed must be 50 or fewer.");
  await db.transaction(async (tx) => {
    const same = await tx.query(
      `select 1 from blood_requests r 
       where hospital_id is not distinct from $1::int and blood_group = $2 and ${OPEN}`,
      [hospitalId, input.bloodGroup],
    );
    if (same.rows.length > 0) {
      throw new InputError(`You already have an open ${input.bloodGroup} alert. Close it first.`);
    }
    await tx.query(
      `insert into blood_requests (hospital_id, blood_group, bags, urgency, message)
       values ($1, $2, $3, $4, $5)`,
      [hospitalId, input.bloodGroup, input.bags, input.urgency, message],
    );
  });
}

export async function closeAlert(
  db: PGlite,
  hospitalId: number | null,
  id: number,
): Promise<void> {
  const { rows } = await db.query(
    `update blood_requests set closed = true
     where id = $1 and hospital_id is not distinct from $2::int and not closed returning id`,
    [id, hospitalId],
  );
  if (rows.length === 0) throw new InputError("This alert is already closed.");
}

export async function listSentAlerts(
  db: PGlite,
  hospitalId: number | null,
): Promise<SentAlert[]> {
  const { rows } = await db.query<SentAlert>(
    `select r.id, r.blood_group as "bloodGroup", r.bags, r.urgency,
            to_char(r.created_at, 'YYYY-MM-DD') as "sentOn",
            ${REPLIES} as replies, ${ENOUGH} as enough
     from blood_requests r
     where r.hospital_id is not distinct from $1::int and ${OPEN} order by r.id desc`,
    [hospitalId],
  );
  return rows;
}

/** Open alerts this donor could help with now. The patient's blood group is not included. */
export async function listDonorAlerts(
  db: PGlite,
  donor: Donor,
  now: Date = new Date(),
): Promise<DonorAlert[]> {
  if ((await currentDeferral(db, donor.id, now)) || (await waitingUntil(db, donor, now))) return [];
  const patients = BLOOD_GROUPS.filter((patient) =>
    redCellDonors(patient).includes(donor.bloodGroup),
  );
  const { rows } = await db.query<DonorAlert>(
    `select r.id, h.name as hospital, h.city, r.urgency, r.message
     from blood_requests r left join organizations h on h.id = r.hospital_id and h.active
     where ${OPEN} and (r.bags is null or ${REPLIES} < ${ENOUGH})
       and case when r.hospital_id is null then r.blood_group = $3
                            else h.id is not null and r.blood_group = any($1) end
     order by (lower(h.city) = lower($2)) desc nulls last,
              array_position(array['now', 'today', 'week'], r.urgency), r.id desc`,
    [patients, donor.city, donor.bloodGroup],
  );
  return rows;
}

/**
 * Shares the donor's details with one hospital, and nobody else: the one that sent the alert or,
 * if the ministry sent it, the one the donor chose.
 */
export async function answerAlert(
  db: PGlite,
  donor: Donor,
  id: number,
  chosenHospitalId?: number,
): Promise<void> {
  if (!(await listDonorAlerts(db, donor)).some((alert) => alert.id === id)) {
    throw new InputError("This alert is closed, has enough donors or no longer matches you.");
  }
  const { rows } = await db.query<{ hospital_id: number | null }>(
    "select hospital_id from blood_requests where id = $1",
    [id],
  );
  const hospitalId = rows[0].hospital_id ?? chosenHospitalId;
  if (!hospitalId) throw new InputError("Choose a hospital.");
  await offerDonation(db, donor, hospitalId, new Date(), id);
}
