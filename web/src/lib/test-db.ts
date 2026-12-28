import { randomUUID } from "node:crypto";
import { openDb, SCHEMA, type Db } from "./db.ts";

/** Set this to run the tests on a real Postgres, like the online website uses. */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

/** The address of a new, empty area in the test database. */
export async function newTestArea(): Promise<string> {
  const { Client } = await import("pg");
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  const client = new Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  await client.query(`create schema ${name}`);
  await client.end();
  const url = new URL(TEST_DATABASE_URL!);
  url.searchParams.set("options", `-c search_path=${name}`);
  return url.href;
}

/** An empty database for one test file. */
export async function openTestDb(): Promise<Db> {
  if (!TEST_DATABASE_URL) return openDb();
  const { openPostgres } = await import("./postgres.ts");
  return openPostgres(await newTestArea(), SCHEMA);
}
