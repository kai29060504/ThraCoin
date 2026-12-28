import type { PGlite } from "@electric-sql/pglite";
import { HOLDER, USABLE } from "./blood-bank.ts";
import type { BloodGroup } from "./blood-groups.ts";
import { InputError } from "./input.ts";

export type Transfer = {
  id: number;
  bagNumber: string;
  bloodGroup: BloodGroup;
  expiresOn: string;
  sentOn: string;
  incoming: boolean;
  /** The other hospital. */
  hospital: string;
};

/** Takes a usable bag out of stock until the other hospital confirms that it arrived. */
export async function sendBag(
  db: PGlite,
  fromId: number,
  bagId: number,
  toId: number,
): Promise<void> {
  if (fromId === toId) throw new InputError("Choose another hospital.");
  await db.transaction(async (tx) => {
    const to = await tx.query(
      "select 1 from organizations where id = $1 and kind = 'hospital' and active",
      [toId],
    );
    if (to.rows.length === 0) throw new InputError("Choose another hospital.");
    const bag = await tx.query(
      `select 1 from donations d join organizations h on h.id = ${HOLDER}
       where d.id = $1 and h.id = $2 and h.active and ${USABLE} for update of d`,
      [bagId, fromId],
    );
    if (bag.rows.length === 0) throw new InputError("Only usable bags in your stock can be sent.");
    await tx.query("insert into transfers (donation_id, from_id, to_id) values ($1, $2, $3)", [
      bagId,
      fromId,
      toId,
    ]);
  });
}

/** Bags on the way to or from this hospital. */
export async function listTransfers(db: PGlite, hospitalId: number): Promise<Transfer[]> {
  const { rows } = await db.query<Transfer>(
    `select t.id, d.bag_number as "bagNumber", donors.blood_group as "bloodGroup",
            to_char(d.expires_on, 'YYYY-MM-DD') as "expiresOn",
            to_char(t.sent_at, 'YYYY-MM-DD') as "sentOn",
            t.to_id = $1 as incoming, other.name as hospital
     from transfers t join donations d on d.id = t.donation_id
       join donors on donors.id = d.donor_id
       join organizations other on other.id = case when t.to_id = $1 then t.from_id else t.to_id end
     where t.ended_at is null and $1 in (t.from_id, t.to_id) order by t.id`,
    [hospitalId],
  );
  return rows;
}

/** The receiving hospital confirms. A damaged bag is rejected and can never be used. */
export async function receiveBag(
  db: PGlite,
  hospitalId: number,
  transferId: number,
  safe: boolean,
): Promise<void> {
  await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ donation_id: number }>(
      `update transfers t set ended_at = now(), result = $3 from organizations h
       where t.id = $1 and t.to_id = $2 and h.id = t.to_id and h.active and t.ended_at is null
       returning t.donation_id`,
      [transferId, hospitalId, safe ? "arrived" : "damaged"],
    );
    if (rows.length === 0) throw new InputError("This bag is no longer on its way to you.");
    await tx.query(
      `update donations set holder_id = $2,
              test_status = case when $3 then test_status else 'rejected' end where id = $1`,
      [rows[0].donation_id, hospitalId, safe],
    );
  });
}

/** The sending hospital takes the bag back into stock, because it never left. */
export async function cancelTransfer(
  db: PGlite,
  hospitalId: number,
  transferId: number,
): Promise<void> {
  const { rows } = await db.query(
    `update transfers set ended_at = now(), result = 'cancelled'
     where id = $1 and from_id = $2 and ended_at is null returning id`,
    [transferId, hospitalId],
  );
  if (rows.length === 0) throw new InputError("This bag already arrived or was cancelled.");
}
