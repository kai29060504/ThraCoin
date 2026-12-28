import type { PGlite } from "@electric-sql/pglite";
import { describe, type Method } from "./thracoin.ts";

export type Activity = { hash: string; title: string; detail: string; at: string };

/** Remembers where to find an action on the blockchain. The blockchain has the real record. */
export async function saveActivity(
  db: PGlite,
  wallet: string,
  hash: string,
  method: Method,
  args: (string | number)[],
): Promise<void> {
  const { title, detail } = describe(method, args);
  await db.query(
    "insert into transactions (hash, wallet, title, detail) values ($1, $2, $3, $4)",
    [hash, wallet, title, detail],
  );
}

export async function listActivity(db: PGlite, wallet: string): Promise<Activity[]> {
  const { rows } = await db.query<Activity>(
    `select hash, title, detail, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as at
     from transactions where wallet = $1 order by created_at desc, hash limit 500`,
    [wallet],
  );
  return rows;
}
