import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { openDb } from "./db.ts";
import { findDonor, listOffers, offerDonation, ownOffer, registerDonor, type Donor } from "./donors.ts";
import { InputError } from "./input.ts";
import { addOrganization } from "./organizations.ts";
import { monthlyTotals } from "./trends.ts";
import { bookVisit, cancelVisit, DAYS_AHEAD, freeVisits, setVisitHours } from "./visits.ts";

const wallet = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;
const rejects = (promise: Promise<unknown>, message: RegExp) =>
  assert.rejects(promise, (error) => error instanceof InputError && message.test(error.message));
const [H1, H2] = [1, 2];
const NOW = new Date(2027, 0, 6, 12); // A Wednesday.
const hours = { days: ["1", "4"], from: "540", to: "600", places: "1" };

let db: PGlite;
let donors: Donor[];

before(async () => {
  db = await openDb();
});
after(() => db.close());
beforeEach(async () => {
  await db.exec("truncate donations, offers, donors, organizations restart identity cascade");
  donors = [];
  for (const n of [H1, H2]) {
    await addOrganization(db, "hospital", { name: `H${n}`, city: "X", wallet: wallet(n) });
  }
  for (const n of [11, 12]) {
    await registerDonor(db, wallet(n), {
      name: `D${n}`, sex: "male", bloodGroup: "O+", city: "X", phone: "1234567", email: "", agreed: true,
    });
    donors.push((await findDonor(db, wallet(n)))!);
    await offerDonation(db, donors.at(-1)!, H1);
  }
});

test("donors can book only when the hospital says so", async () => {
  assert.deepEqual(await freeVisits(db, H1, NOW), []);
  await rejects(setVisitHours(db, H1, { ...hours, to: "540" }), /after/);
  await rejects(setVisitHours(db, H1, { ...hours, days: ["7"] }), /days/);
  await rejects(setVisitHours(db, H1, { ...hours, from: "545" }), /times/);
  await setVisitHours(db, H1, hours);
  const free = await freeVisits(db, H1, NOW);
  // Tomorrow is a Thursday. Mondays and Thursdays in two weeks make four days.
  assert.deepEqual(free.map(({ day }) => day), ["2027-01-07", "2027-01-11", "2027-01-14", "2027-01-18"]);
  assert.deepEqual(free[0].times, ["09:00", "09:30"]);
  assert.equal(DAYS_AHEAD, 14);
});

test("a full time cannot be booked, and a cancelled one is free again", async () => {
  await setVisitHours(db, H1, hours);
  await bookVisit(db, donors[0], "2027-01-07", "09:00", NOW);
  assert.equal((await ownOffer(db, donors[0].id))?.visitAt, "2027-01-07 09:00");
  await rejects(bookVisit(db, donors[1], "2027-01-07", "09:00", NOW), /no longer free/);
  await rejects(bookVisit(db, donors[1], "2027-01-08", "09:00", NOW), /no longer free/);
  await rejects(bookVisit(db, donors[1], "2027-01-06", "09:00", NOW), /no longer free/);
  await bookVisit(db, donors[1], "2027-01-07", "09:30", NOW);
  assert.deepEqual((await listOffers(db, H1)).map(({ visitAt }) => visitAt), ["2027-01-07 09:00", "2027-01-07 09:30"]);
  await cancelVisit(db, donors[0].id);
  await rejects(cancelVisit(db, donors[0].id), /no visit/);
  await bookVisit(db, donors[1], "2027-01-07", "09:00", NOW);
});

test("choosing another hospital ends the booking", async () => {
  await setVisitHours(db, H1, hours);
  await bookVisit(db, donors[0], "2027-01-07", "09:00", NOW);
  await offerDonation(db, donors[0], H1);
  assert.ok((await ownOffer(db, donors[0].id))?.visitAt);
  await offerDonation(db, donors[0], H2);
  assert.equal((await ownOffer(db, donors[0].id))?.visitAt, null);
});

test("monthly totals cover twelve months, also the empty ones", async () => {
  const totals = await monthlyTotals(db, NOW);
  assert.equal(totals.length, 12);
  assert.deepEqual(totals[0], { month: "2026-02", donations: 0, used: 0 });
  assert.equal(totals[11].month, "2027-01");
});
