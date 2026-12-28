import type { PGlite } from "@electric-sql/pglite";
import type { BloodGroup } from "./blood-groups.ts";
import { InputError } from "./input.ts";

export const MAX_DEFERRAL_DAYS = 5 * 365;

export type KnownDonor = { id: number; name: string; bloodGroup: BloodGroup; hasId: boolean };
export type OwnDeferral = { id: number; name: string; until: string | null };

/** Donors (d) who offered to come, donated or were deferred at hospital $1. */
export const KNOWN = `(exists (select 1 from offers o where o.donor_id = d.id and o.hospital_id = $1)
  or exists (select 1 from donations x where x.donor_id = d.id and x.hospital_id = $1)
  or exists (select 1 from deferrals f where f.donor_id = d.id and f.hospital_id = $1))`;

/** The only donors this hospital can defer. */
export async function listKnownDonors(db: PGlite, hospitalId: number): Promise<KnownDonor[]> {
  const { rows } = await db.query<KnownDonor>(
    `select d.id, d.name, d.blood_group as "bloodGroup",
            d.id_code is not null as "hasId"
     from donors d
     where ${KNOWN} order by lower(d.name), d.id`,
    [hospitalId],
  );
  return rows;
}

/**
 * Stops a donor from giving blood at any hospital. `until` is the first day they may give again,
 * or null for never. It replaces this hospital's earlier decision, but not another hospital's.
 */
export async function deferDonor(
  db: PGlite,
  hospitalId: number,
  donorId: number,
  until: string | null,
  now: Date = new Date(),
): Promise<void> {
  if (until !== null) {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(until) ? Date.parse(until) : NaN;
    const days = (day - Date.parse(now.toISOString().slice(0, 10))) / (24 * 60 * 60 * 1000);
    if (!(days >= 1 && days <= MAX_DEFERRAL_DAYS)) {
      throw new InputError("Choose a date from tomorrow up to 5 years from now.");
    }
  }
  await db.transaction(async (tx) => {
    // Locked like recordDonation does, so a donation cannot be recorded in between.
    const donor = await tx.query(
      `select 1 from donors d where d.id = $2 and ${KNOWN}
         and exists (select 1 from organizations h where h.id = $1 and h.active) for update of d`,
      [hospitalId, donorId],
    );
    if (donor.rows.length === 0) throw new InputError("Choose a donor of this hospital.");
    await tx.query(
      `update deferrals set lifted_at = now()
       where donor_id = $1 and hospital_id = $2 and lifted_at is null`,
      [donorId, hospitalId],
    );
    await tx.query("insert into deferrals (donor_id, hospital_id, until) values ($1, $2, $3)", [
      donorId,
      hospitalId,
      until,
    ]);
    await tx.query("delete from offers where donor_id = $1", [donorId]);
  });
}

/** This hospital's decisions that still apply. */
export async function listDeferrals(db: PGlite, hospitalId: number): Promise<OwnDeferral[]> {
  const { rows } = await db.query<OwnDeferral>(
    `select f.id, d.name, to_char(f.until, 'YYYY-MM-DD') as until
     from deferrals f join donors d on d.id = f.donor_id
     where f.hospital_id = $1 and f.lifted_at is null and (f.until is null or f.until > current_date)
     order by f.until nulls last, f.id`,
    [hospitalId],
  );
  return rows;
}

/** Only the hospital that deferred the donor can undo it. */
export async function liftDeferral(db: PGlite, hospitalId: number, id: number): Promise<void> {
  const { rows } = await db.query(
    `update deferrals set lifted_at = now()
     where id = $1 and hospital_id = $2 and lifted_at is null returning id`,
    [id, hospitalId],
  );
  if (rows.length === 0) throw new InputError("This was already ended.");
}
