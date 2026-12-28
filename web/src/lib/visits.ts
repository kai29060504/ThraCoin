import type { PGlite } from "@electric-sql/pglite";
import { checkWait, type Donor } from "./donors.ts";
import { InputError, wholeNumber } from "./input.ts";

// Donors book a time to give blood. All times are the hospital's own, without a time zone.

export type VisitHours = {
  /** 0 is Sunday. None means that the hospital takes no bookings. */
  days: number[];
  /** Minutes after midnight. The last visit ends at `to`. */
  from: number;
  to: number;
  /** How many donors can come at the same time. */
  places: number;
};
export type VisitDay = { day: string; times: string[] };

export const VISIT_MINUTES = 30;
/** How many days ahead donors can book, starting tomorrow so that staff can prepare. */
export const DAYS_AHEAD = 14;

export const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const COLUMNS =
  "visit_days as days, visit_from as \"from\", visit_to as \"to\", visit_places as places";

export async function getVisitHours(db: PGlite, hospitalId: number): Promise<VisitHours> {
  const { rows } = await db.query<VisitHours>(
    `select ${COLUMNS} from organizations where id = $1 and kind = 'hospital' and active`,
    [hospitalId],
  );
  if (!rows[0]) throw new InputError("Choose a hospital.");
  return rows[0];
}

/** Visits that are already booked stay as they are. */
export async function setVisitHours(
  db: PGlite,
  hospitalId: number,
  input: { days: string[]; from: string; to: string; places: string },
): Promise<void> {
  const days = [...new Set(input.days)].map(Number).sort();
  if (days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
    throw new InputError("Choose the days again.");
  }
  const [from, to] = [Number(input.from), Number(input.to)];
  if (![from, to].every((time) => Number.isInteger(time) && time >= 0 && time <= 1440 && time % VISIT_MINUTES === 0)) {
    throw new InputError("Choose the times again.");
  }
  if (to <= from) throw new InputError("The closing time must be after the opening time.");
  const places = wholeNumber(input.places, "Donors at the same time");
  if (places > 50) throw new InputError("Donors at the same time must be 50 or fewer.");
  await db.query(
    `update organizations set visit_days = $2, visit_from = $3, visit_to = $4, visit_places = $5
     where id = $1`,
    [hospitalId, days, from, to, places],
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Tomorrow and the days after it, as dates. */
function daysAhead(now: Date): Date[] {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(today + (i + 1) * DAY_MS));
}

/** Every time that still has a place. */
export async function freeVisits(
  db: Pick<PGlite, "query">,
  hospitalId: number,
  now: Date = new Date(),
): Promise<VisitDay[]> {
  const { rows } = await db.query<VisitHours>(
    `select ${COLUMNS} from organizations where id = $1 and kind = 'hospital' and active`,
    [hospitalId],
  );
  const hours = rows[0];
  if (!hours) return [];
  const booked = await db.query<{ at: string; count: number }>(
    `select to_char(visit_at, 'YYYY-MM-DD HH24:MI') as at, count(*)::int as count
     from offers where hospital_id = $1 and visit_at is not null group by visit_at`,
    [hospitalId],
  );
  const full = new Set(booked.rows.flatMap(({ at, count }) => (count >= hours.places ? at : [])));
  const times: string[] = [];
  for (let time = hours.from; time + VISIT_MINUTES <= hours.to; time += VISIT_MINUTES) {
    times.push(clock(time));
  }
  return daysAhead(now)
    .filter((date) => hours.days.includes(date.getUTCDay()))
    .map((date) => {
      const day = date.toISOString().slice(0, 10);
      return { day, times: times.filter((time) => !full.has(`${day} ${time}`)) };
    })
    .filter((day) => day.times.length > 0);
}

/** Books a time at the hospital the donor chose. A new time replaces the old one. */
export async function bookVisit(
  db: PGlite,
  donor: Donor,
  day: string,
  time: string,
  now: Date = new Date(),
): Promise<void> {
  await db.transaction(async (tx) => {
    await checkWait(tx, donor, now);
    // Locked, so that two donors cannot take the last place together.
    const { rows } = await tx.query<{ id: number }>(
      `select id from organizations
       where id = (select hospital_id from offers where donor_id = $1) for update`,
      [donor.id],
    );
    if (!rows[0]) throw new InputError("Offer to donate at a hospital first.");
    const free = await freeVisits(tx, rows[0].id, now);
    if (!free.some((date) => date.day === day && date.times.includes(time))) {
      throw new InputError("This time is no longer free. Choose another one.");
    }
    await tx.query("update offers set visit_at = $2::timestamp where donor_id = $1", [
      donor.id,
      `${day} ${time}`,
    ]);
  });
}

/** The donor's offer stays, so the hospital can still call them. */
export async function cancelVisit(db: PGlite, donorId: number): Promise<void> {
  const { rows } = await db.query(
    "update offers set visit_at = null where donor_id = $1 and visit_at is not null returning donor_id",
    [donorId],
  );
  if (rows.length === 0) throw new InputError("You have no visit booked.");
}
