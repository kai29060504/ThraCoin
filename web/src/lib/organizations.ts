import type { PGlite } from "@electric-sql/pglite";
import { InputError, required, walletAddress } from "./input.ts";

export type OrgKind = "hospital" | "store";
export type Organization = {
  id: number;
  kind: OrgKind;
  name: string;
  city: string;
  wallet: string;
};

const COLUMNS = "id, kind, name, city, wallet";

export async function listOrganizations(db: PGlite, kind: OrgKind): Promise<Organization[]> {
  const { rows } = await db.query<Organization>(
    `select ${COLUMNS} from organizations where active and kind = $1 order by name`,
    [kind],
  );
  return rows;
}

export async function getOrganization(db: PGlite, id: number): Promise<Organization | null> {
  const { rows } = await db.query<Organization>(
    `select ${COLUMNS} from organizations where active and id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function findOrganization(db: PGlite, wallet: string): Promise<Organization | null> {
  const { rows } = await db.query<Organization>(
    `select ${COLUMNS} from organizations where active and wallet = $1`,
    [wallet],
  );
  return rows[0] ?? null;
}

/** Names by wallet, including removed organizations, which may still be owed money. */
export async function organizationNames(db: PGlite): Promise<Map<string, string>> {
  const { rows } = await db.query<{ wallet: string; name: string }>(
    "select wallet, name from organizations order by active, id",
  );
  return new Map(rows.map((row) => [row.wallet, row.name]));
}

export async function addOrganization(
  db: PGlite,
  kind: OrgKind,
  input: { name: string; city: string; wallet: string },
): Promise<string> {
  const name = required(input.name, "Name");
  const city = required(input.city, "City");
  const wallet = walletAddress(input.wallet);

  await db.transaction(async (tx) => {
    const same = await tx.query(
      `select 1 from organizations
       where active and (wallet = $1 or (kind = $2 and lower(name) = lower($3)))`,
      [wallet, kind, name],
    );
    if (same.rows.length > 0) throw new InputError("This name or wallet is already in use.");
    const donor = await tx.query("select 1 from donors where wallet = $1", [wallet]);
    if (donor.rows.length > 0) throw new InputError("This wallet belongs to a donor.");
    await tx.query(
      "insert into organizations (kind, name, city, wallet) values ($1, $2, $3, $4)",
      [kind, name, city, wallet],
    );
  });
  return wallet;
}

/** Closes an organization but keeps its records, so past bags can still be traced. */
export async function removeOrganization(db: PGlite, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const { rows } = await tx.query(
      "update organizations set active = false where id = $1 and active returning id",
      [id],
    );
    if (rows.length === 0) throw new InputError("This was already removed.");
    await tx.query("delete from offers where hospital_id = $1", [id]);
  });
}

/** Shown to everyone on the front page. */
export async function publicTotals(
  db: PGlite,
): Promise<{ hospitals: number; stores: number; donations: number }> {
  const { rows } = await db.query<{ hospitals: number; stores: number; donations: number }>(
    `select (select count(*)::int from organizations where active and kind = 'hospital') as hospitals,
            (select count(*)::int from organizations where active and kind = 'store') as stores,
            (select count(*)::int from donations) as donations`,
  );
  return rows[0];
}
