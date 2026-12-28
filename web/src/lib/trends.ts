import type { PGlite } from "@electric-sql/pglite";

export type Month = { month: string; donations: number; used: number };

/** Donations and used bags in each of the last 12 months, oldest first. Only counts, no people. */
export async function monthlyTotals(db: PGlite, now: Date = new Date()): Promise<Month[]> {
  const { rows } = await db.query<Month>(
    `with months as (
       select generate_series(date_trunc('month', $1::timestamptz at time zone 'UTC') - interval '11 months',
                              date_trunc('month', $1::timestamptz at time zone 'UTC'), interval '1 month') as start
     )
     select to_char(start, 'YYYY-MM') as month,
       (select count(*)::int from donations where not disputed
          and date_trunc('month', donated_at at time zone 'UTC') = start) as donations,
       (select count(*)::int from donations
          where date_trunc('month', used_at at time zone 'UTC') = start) as used
     from months order by start`,
    [now.toISOString()],
  );
  return rows;
}
