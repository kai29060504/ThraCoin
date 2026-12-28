import type { PGlite } from "@electric-sql/pglite";
import type { BloodGroup } from "./blood-groups.ts";
import { KNOWN } from "./deferrals.ts";
import { parseBloodGroup } from "./donors.ts";
import { InputError } from "./input.ts";

export const REASONS = {
  typing: "It was typed in wrongly",
  retest: "A new lab test gave another result",
} as const;
export type Reason = keyof typeof REASONS;

export type Correction = {
  id: number;
  /** Null if another hospital collected the bags. */
  donor: string | null;
  oldGroup: BloodGroup;
  newGroup: BloodGroup;
  reason: Reason;
  hospital: string;
  madeOn: string;
  /** Bags this hospital collected or has, that carried the old group. */
  bags: { bagNumber: string; used: boolean }[];
};

/**
 * Corrects a tested blood group and keeps a record of it. Unused bags from this donor, at every
 * hospital, have a wrong label, so they leave the stock until they are tested again.
 */
export async function correctBloodGroup(
  db: PGlite,
  hospitalId: number,
  donorId: number,
  input: { bloodGroup: string; reason: string },
): Promise<{ recheck: number; used: number }> {
  const bloodGroup = parseBloodGroup(input.bloodGroup);
  if (!Object.hasOwn(REASONS, input.reason)) throw new InputError("Choose a reason.");
  return db.transaction(async (tx) => {
    const { rows } = await tx.query<{ blood_group: BloodGroup; donated: boolean }>(
      `select d.blood_group, exists (select 1 from donations x where x.donor_id = d.id) as donated
       from donors d where d.id = $2 and ${KNOWN}
         and exists (select 1 from organizations h where h.id = $1 and h.active) for update of d`,
      [hospitalId, donorId],
    );
    if (rows.length === 0) throw new InputError("Choose a donor of this hospital.");
    const old = rows[0].blood_group;
    if (!rows[0].donated) {
      throw new InputError("This donor has no donations yet. The first one sets their blood group.");
    }
    if (old === bloodGroup) throw new InputError(`This donor's blood group is already ${old}.`);

    await tx.query("update donors set blood_group = $2 where id = $1", [donorId, bloodGroup]);
    await tx.query(
      `insert into group_corrections (donor_id, hospital_id, old_group, new_group, reason)
       values ($1, $2, $3, $4, $5)`,
      [donorId, hospitalId, old, bloodGroup, input.reason],
    );
    const recheck = await tx.query(
      `update donations set test_status = 'testing', tested_at = null
       where donor_id = $1 and used_at is null and test_status = 'passed'
         and expires_on >= current_date returning id`,
      [donorId],
    );
    const used = await tx.query(
      "select 1 from donations where donor_id = $1 and used_at is not null",
      [donorId],
    );
    return { recheck: recheck.rows.length, used: used.rows.length };
  });
}

/** Corrections that affect bags of this hospital, whoever made them. */
export async function listCorrections(db: PGlite, hospitalId: number): Promise<Correction[]> {
  const { rows } = await db.query<Correction>(
    `select c.id, case when bool_or(x.hospital_id = $1) then d.name end as donor, c.old_group as "oldGroup", c.new_group as "newGroup", c.reason,
            h.name as hospital, to_char(c.created_at, 'YYYY-MM-DD') as "madeOn",
            json_agg(json_build_object('bagNumber', x.bag_number, 'used', x.used_at is not null)
                     order by x.id) as bags
     from group_corrections c
       join donors d on d.id = c.donor_id
       join organizations h on h.id = c.hospital_id
       join donations x on x.donor_id = c.donor_id
         and $1 in (x.hospital_id, coalesce(x.holder_id, x.hospital_id))
         and x.donated_at <= c.created_at
         and (x.used_at is null or x.used_at <= c.created_at)
     group by c.id, d.name, h.name order by c.id desc limit 500`,
    [hospitalId],
  );
  return rows;
}
