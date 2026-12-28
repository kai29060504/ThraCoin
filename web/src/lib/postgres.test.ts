import assert from "node:assert/strict";
import { test } from "node:test";
import { SCHEMA } from "./db.ts";
import { offerDonation, findDonor, registerDonor } from "./donors.ts";
import { InputError } from "./input.ts";
import { addOrganization } from "./organizations.ts";
import { openPostgres } from "./postgres.ts";
import { nextNonce, saveNonce } from "./relayer.ts";
import { newTestArea, TEST_DATABASE_URL } from "./test-db.ts";
import { bookVisit, freeVisits } from "./visits.ts";

const skip = !TEST_DATABASE_URL && "TEST_DATABASE_URL is not set";
const wallet = (n: number) => `0x${String(n).padStart(40, "1")}`;

test("servers that start at the same time prepare the tables once", { skip }, async () => {
  const url = await newTestArea();
  const servers = await Promise.all([1, 2, 3, 4].map(() => openPostgres(url, SCHEMA)));
  const { rows } = await servers[0].query("select * from schema_version");
  assert.equal(rows.length, 1);
  // A new version of the website adds its changes.
  const next = await openPostgres(url, `${SCHEMA} create table extra (id integer);`);
  assert.deepEqual((await next.query("select * from extra")).rows, []);
  await Promise.all([...servers, next].map((db) => db.close()));
});

test("two servers never give away the same visit or transaction number", { skip }, async () => {
  const url = await newTestArea();
  const [a, b] = await Promise.all([openPostgres(url, SCHEMA), openPostgres(url, SCHEMA)]);
  await addOrganization(a, "hospital", { name: "One", city: "City", wallet: wallet(1) });
  await a.query("update organizations set visit_days = '{0,1,2,3,4,5,6}', visit_places = 1");
  const donors = await Promise.all(
    [2, 3, 4, 5].map(async (n) => {
      await registerDonor(a, wallet(n), {
        name: `Donor ${n}`, sex: "male", bloodGroup: "A+", city: "City", phone: "1234567", email: "", agreed: true,
      });
      const donor = (await findDonor(a, wallet(n)))!;
      await offerDonation(a, donor, 1);
      return donor;
    }),
  );
  const [{ day, times }] = await freeVisits(a, 1);
  const results = await Promise.allSettled(
    donors.map((donor, i) => bookVisit(i % 2 ? a : b, donor, day, times[0])),
  );
  assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
  for (const result of results) {
    if (result.status === "rejected") assert.ok(result.reason instanceof InputError, String(result.reason));
  }

  const numbers = await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      (i % 2 ? a : b).transaction(async (tx) => {
        const nonce = await nextNonce(tx, "0xfee", 5);
        await saveNonce(tx, "0xfee", nonce);
        return nonce;
      }, 3),
    ),
  );
  assert.deepEqual(numbers.sort((x, y) => x - y), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  await Promise.all([a.close(), b.close()]);
});
