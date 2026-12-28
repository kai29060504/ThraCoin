import { createHash } from "node:crypto";
import { attachDatabasePool } from "@vercel/functions";
import { Pool, types } from "pg";
import type { Db } from "./db.ts";

// The online database, for a website that runs on several servers at once. The version on your own
// computer uses PGlite instead. Both must behave the same way.

const DATA_TURN = 1;
const SCHEMA_TURN = 2;

/** Reads values like PGlite does: whole numbers as numbers, and dates as midnight in UTC. */
const PARSERS = new Map<number, (text: string) => unknown>([
  [types.builtins.INT8, Number],
  [types.builtins.DATE, (text) => new Date(`${text}T00:00:00Z`)],
  [types.builtins.TIMESTAMP, (text) => new Date(`${text.replace(" ", "T")}Z`)],
]);

/** Opens the database, and creates or updates its tables if `schema` changed. */
export async function openPostgres(url: string, schema: string): Promise<Db> {
  const pool = new Pool({
    connectionString: url,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 15_000,
    types: {
      getTypeParser: (id, format) =>
        (format !== "binary" && PARSERS.get(id)) || types.getTypeParser(id, format),
    },
  });
  // The database closes unused connections. The pool then opens new ones.
  pool.on("error", (error) => console.error("Database connection closed:", error.message));
  attachDatabasePool(pool);

  const db: Db = {
    query: (text, values) => pool.query(text, values) as never,
    exec: (text) => pool.query(text),
    async transaction(work, turn = DATA_TURN) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query("begin");
        // Other servers wait here, so two people cannot take the same bag, item or time.
        await client.query("select pg_advisory_xact_lock($1)", [turn]);
        const result = await work({ query: (text, values) => client.query(text, values) as never });
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback").catch((problem) => {
          broken = problem;
        });
        throw error;
      } finally {
        client.release(broken);
      }
    },
    close: () => pool.end(),
  };

  try {
    await updateTables(db, schema);
  } catch (error) {
    await pool.end();
    throw error;
  }
  return db;
}

async function updateTables(db: Db, schema: string): Promise<void> {
  const version = createHash("sha256").update(schema).digest("hex");
  const isCurrent = async ({ query }: Pick<Db, "query">) => {
    const table = await query<{ found: boolean }>("select to_regclass('schema_version') is not null as found");
    if (!table.rows[0].found) return false;
    return (await query("select 1 from schema_version where version = $1", [version])).rows.length > 0;
  };
  // Servers start often, and changing tables would make everyone wait.
  if (await isCurrent(db)) return;
  await db.transaction(async (tx) => {
    if (await isCurrent(tx)) return;
    await tx.query(schema);
    await tx.query("create table if not exists schema_version (version text not null)");
    await tx.query("delete from schema_version");
    await tx.query("insert into schema_version values ($1)", [version]);
  }, SCHEMA_TURN);
}
