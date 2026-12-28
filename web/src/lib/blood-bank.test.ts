import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { getReward, listBags, listHospitalStock, markBagUsed, recordDonation } from "./blood-bank.ts";
import { openDb } from "./db.ts";
import {
  findDonor,
  listOffers,
  listOwnDonations,
  offerDonation,
  offeredHospital,
  registerDonor,
  waitingUntil,
} from "./donors.ts";
import { BLOOD_GROUPS, redCellDonors, type BloodGroup } from "./blood-groups.ts";
import {
  answerAlert,
  closeAlert,
  findBlood,
  listDonorAlerts,
  listHospitalAlerts,
  sendAlert,
} from "./find-blood.ts";
import { InputError } from "./input.ts";
import {
  addOrganization,
  getOrganization,
  listOrganizations,
  removeOrganization,
} from "./organizations.ts";
import { seedDemoData } from "./seed.ts";

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);
const dateIn = (days: number, from = new Date()) =>
  new Date(from.getTime() + days * DAY).toISOString().slice(0, 10);
const wallet = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;
const rejects = (promise: Promise<unknown>, message: RegExp) =>
  assert.rejects(promise, (error) => error instanceof InputError && message.test(error.message));

let db: PGlite;
let a: number;
let b: number;

function donate(hospital: number, changes = {}, now = new Date()) {
  const input = {
    donorName: "Test Donor",
    wallet: wallet(1),
    sex: "male",
    bloodGroup: "O-",
    bagNumber: "BAG-1",
    expiresOn: dateIn(35, now),
    ...changes,
  };
  return recordDonation(db, hospital, input, now);
}
const stockOf = async (id: number) =>
  (await listHospitalStock(db)).find((hospital) => hospital.id === id)?.stock;

before(async () => {
  db = await openDb();
});
after(() => db.close());
beforeEach(async () => {
  await db.exec("truncate blood_requests, offers, donations, donors, organizations restart identity cascade");
  await addOrganization(db, "hospital", { name: "A", city: "X", wallet: wallet(100) });
  await addOrganization(db, "hospital", { name: "B", city: "Y", wallet: wallet(101) });
  [a, b] = (await listHospitalStock(db)).map((hospital) => hospital.id);
});

test("a donation adds stock and using the bag removes it", async () => {
  await donate(a);
  assert.equal((await stockOf(a))?.["O-"], 1);
  assert.equal((await stockOf(b))?.["O-"], 0);

  const [bag] = await listBags(db, a);
  assert.equal(bag.status, "available");
  await markBagUsed(db, a, bag.id, "P-7");
  assert.equal((await stockOf(a))?.["O-"], 0);
  const [used] = await listBags(db, a);
  assert.equal(used.status, "used");
  assert.equal(used.patientId, "P-7");
  await rejects(markBagUsed(db, a, bag.id, "P-8"), /not available/);
});

test("a hospital cannot see or use another hospital's bags", async () => {
  await donate(a);
  const [bag] = await listBags(db, a);
  assert.deepEqual(await listBags(db, b), []);
  await rejects(markBagUsed(db, b, bag.id, "P-1"), /not available/);
});

test("the ministry's data contains no donor or patient details", async () => {
  await donate(a);
  const [hospital] = await listHospitalStock(db);
  assert.deepEqual(Object.keys(hospital).sort(), ["city", "id", "kind", "name", "stock", "wallet"]);
});

test("expired bags leave stock and cannot be used", async () => {
  const then = daysAgo(40);
  await donate(a, { expiresOn: dateIn(35, then) }, then);
  const [bag] = await listBags(db, a);
  assert.equal(bag.status, "expired");
  assert.equal((await stockOf(a))?.["O-"], 0);
  await rejects(markBagUsed(db, a, bag.id, "P-1"), /not available/);
});

test("stock can be counted without the bags that expire soon", async () => {
  await donate(a, { expiresOn: dateIn(3) });
  await donate(a, { expiresOn: dateIn(20), wallet: wallet(2), bagNumber: "BAG-2" });
  const count = async (days: number) => (await listHospitalStock(db, days))[0].stock["O-"];
  assert.deepEqual([await count(0), await count(3), await count(7)], [2, 2, 1]);
});

for (const [sex, early, allowed] of [
  ["male", 89, 90],
  ["female", 119, 120],
] as const) {
  test(`${sex} donors wait ${allowed} days, even at another hospital`, async () => {
    const now = new Date();
    const at = (days: number) => new Date(now.getTime() - days * DAY);
    await donate(a, { sex, wallet: wallet(1) }, at(early));
    await rejects(donate(b, { sex, wallet: wallet(1) }, now), /must wait/);
    await donate(a, { sex, wallet: wallet(2), bagNumber: "BAG-2" }, at(allowed));
    await donate(b, { sex, wallet: wallet(2) }, now);
  });
}

test("a known wallet must keep its blood group and sex", async () => {
  await donate(a, {}, daysAgo(200));
  await rejects(donate(a, { bagNumber: "BAG-2", bloodGroup: "A+" }), /does not match/);
  await rejects(donate(a, { bagNumber: "BAG-2", sex: "female" }), /does not match/);
});

test("bad donation details are rejected and nothing is saved", async () => {
  await rejects(donate(a, { donorName: " " }), /name is required/);
  await rejects(donate(a, { wallet: "0x123" }), /Wallet address/);
  await rejects(donate(a, { wallet: wallet(0) }), /Wallet address/);
  await rejects(donate(a, { wallet: wallet(100) }), /belongs to a hospital/);
  await rejects(donate(a, { sex: "" }), /sex/);
  await rejects(donate(a, { bloodGroup: "C+" }), /blood group/);
  for (const expiresOn of ["", "nonsense", dateIn(0), dateIn(43)]) {
    await rejects(donate(a, { expiresOn }), /Expiry date/);
  }
  assert.deepEqual(await listBags(db, a), []);
});

test("bag numbers are unique within a hospital", async () => {
  await donate(a);
  await rejects(donate(a, { wallet: wallet(2) }), /already recorded/);
  await donate(b, { wallet: wallet(2) });
});

test("duplicate hospitals are rejected", async () => {
  await rejects(addOrganization(db, "hospital", { name: "a", city: "X", wallet: wallet(102) }), /already in use/);
  await rejects(addOrganization(db, "hospital", { name: "C", city: "X", wallet: wallet(100) }), /already in use/);
  await donate(a);
  await rejects(addOrganization(db, "hospital", { name: "C", city: "X", wallet: wallet(1) }), /donor/);
});

test("a removed hospital keeps its records but cannot change them", async () => {
  await donate(a);
  const [bag] = await listBags(db, a);
  await removeOrganization(db, a);
  assert.equal(await getOrganization(db, a), null);
  assert.equal(await stockOf(a), undefined);
  assert.equal((await listBags(db, a)).length, 1);
  await rejects(donate(a, { wallet: wallet(2), bagNumber: "BAG-2" }), /not active/);
  await rejects(markBagUsed(db, a, bag.id, "P-1"), /not available/);
  await rejects(removeOrganization(db, a), /already removed/);
  await addOrganization(db, "hospital", { name: "A", city: "X", wallet: wallet(100) });
});

test("demo data is added once, and only to an empty database", async () => {
  await seedDemoData(db);
  assert.equal((await listHospitalStock(db)).length, 2);

  await db.exec("truncate offers, donations, donors, organizations restart identity cascade");
  await seedDemoData(db);
  await seedDemoData(db);
  const hospitals = await listHospitalStock(db);
  assert.equal(hospitals.length, 3);
  assert.equal(hospitals.find((h) => h.name === "Demo City Hospital")?.stock["O+"], 12);
});

const details = {
  name: "Reg Donor",
  sex: "female",
  bloodGroup: "A+",
  city: "X",
  phone: "+100 555 0100",
  agreed: true,
};
async function registered(n: number) {
  await registerDonor(db, wallet(n), details);
  return (await findDonor(db, wallet(n)))!;
}

test("a donor's offer is visible only to the chosen hospital, until they donate", async () => {
  const donor = await registered(1);
  await offerDonation(db, donor, a);
  await offerDonation(db, donor, b);
  assert.equal(await offeredHospital(db, donor.id), "B");
  assert.deepEqual(await listOffers(db, a), []);
  assert.equal((await listOffers(db, b))[0].phone, details.phone);

  // The hospital's test result replaces what the donor typed.
  await donate(b, { sex: "female", bloodGroup: "B-" });
  assert.equal((await findDonor(db, wallet(1)))?.bloodGroup, "B-");
  assert.deepEqual(await listOffers(db, b), []);
  assert.equal(await waitingUntil(db, donor), dateIn(120));
  await rejects(offerDonation(db, donor, a), /must wait/);
});

test("registration checks its details and the wallet", async () => {
  const register = (changes: object, n = 1) =>
    registerDonor(db, wallet(n), { ...details, ...changes });
  await rejects(register({ name: "" }), /Name/);
  await rejects(register({ phone: "call me" }), /phone/);
  await rejects(register({ agreed: false }), /confirm your age/);
  await rejects(register({}, 100), /hospital or store/);
  await register({});
  await rejects(register({}), /already registered/);
});

test("a donor learns that blood was used, but not where, when or for whom", async () => {
  await donate(a);
  const [bag] = await listBags(db, a);
  await markBagUsed(db, a, bag.id, "SECRET-PATIENT");
  const donor = (await findDonor(db, wallet(1)))!;
  const [own] = await listOwnDonations(db, donor.id);
  assert.deepEqual(Object.keys(own).sort(), ["chainId", "donatedOn", "id", "used"]);
  assert.equal(own.used, true);
});

test("a hospital can only send rewards for its own donations", async () => {
  const reward = await donate(a);
  const [bag] = await listBags(db, a);
  assert.deepEqual(await getReward(db, a, bag.id), reward);
  assert.match(reward.chainId, /^0x[0-9a-f]{64}$/);
  await rejects(getReward(db, b, bag.id), /no reward/);
});

test("a store is not a hospital", async () => {
  await addOrganization(db, "store", { name: "S", city: "X", wallet: wallet(200) });
  const [store] = await listOrganizations(db, "store");
  await rejects(donate(store.id), /not active/);
  await rejects(offerDonation(db, await registered(1), store.id), /Choose a hospital/);
  assert.equal((await listHospitalStock(db)).length, 2);
});

test("red cell compatibility follows the standard table", () => {
  const table: Record<BloodGroup, BloodGroup[]> = {
    "O-": ["O-"],
    "O+": ["O-", "O+"],
    "A-": ["O-", "A-"],
    "A+": ["O-", "O+", "A-", "A+"],
    "B-": ["O-", "B-"],
    "B+": ["O-", "O+", "B-", "B+"],
    "AB-": ["O-", "A-", "B-", "AB-"],
    "AB+": [...BLOOD_GROUPS],
  };
  for (const patient of BLOOD_GROUPS) {
    assert.deepEqual(redCellDonors(patient).sort(), table[patient].sort(), patient);
    assert.equal(redCellDonors(patient)[0] !== undefined, true);
  }
  assert.equal(redCellDonors("A+")[0], "A+");
});

const alert = { bloodGroup: "O-" as const, bags: 2, urgency: "today" as const, message: "Help" };

test("find blood lists suitable stock and counts only donors who can give now", async () => {
  await donate(b, { bloodGroup: "O-" });
  await donate(b, { wallet: wallet(2), bagNumber: "BAG-2", bloodGroup: "A+" });
  const hospital = (await getOrganization(db, a))!;
  await registered(3); // A+, never donated
  assert.deepEqual(await findBlood(db, hospital, "A-"), {
    own: null,
    others: [{ name: "B", city: "Y", bags: [["O-", 1]] }],
    donors: 0,
  });
  assert.equal((await findBlood(db, hospital, "A+")).donors, 1);
  await donate(a, { wallet: wallet(3), sex: "female", bloodGroup: "A+" });
  const after = await findBlood(db, hospital, "A+");
  assert.equal(after.donors, 0);
  assert.deepEqual(after.own?.bags, [["A+", 1]]);
});

test("alerts reach only suitable donors, and only the sender sees who replies", async () => {
  const donor = await registered(1); // A+
  await sendAlert(db, a, alert);
  assert.deepEqual(await listDonorAlerts(db, donor), []);
  const [unsuitable] = await listHospitalAlerts(db, a);
  await rejects(answerAlert(db, donor, unsuitable.id), /no longer matches/);

  await sendAlert(db, a, { ...alert, bloodGroup: "AB+" });
  const [shown] = await listDonorAlerts(db, donor);
  assert.deepEqual(Object.keys(shown).sort(), ["city", "hospital", "id", "message", "urgency"]);
  await answerAlert(db, donor, shown.id);
  assert.equal((await listOffers(db, a))[0].answeredAlert, true);
  assert.deepEqual(await listOffers(db, b), []);
  assert.equal((await listHospitalAlerts(db, a))[0].replies, 1);
});

test("alerts can be closed only by their hospital, expire, and are not repeated", async () => {
  const donor = await registered(1);
  await sendAlert(db, a, { ...alert, bloodGroup: "A+" });
  await rejects(sendAlert(db, a, { ...alert, bloodGroup: "A+" }), /already have an open/);
  const [open] = await listHospitalAlerts(db, a);
  await rejects(closeAlert(db, b, open.id), /already closed/);
  await closeAlert(db, a, open.id);
  assert.deepEqual(await listDonorAlerts(db, donor), []);

  await sendAlert(db, a, { ...alert, bloodGroup: "A+" });
  await db.exec("update blood_requests set created_at = now() - interval '8 days'");
  assert.deepEqual(await listDonorAlerts(db, donor), []);
  assert.deepEqual(await listHospitalAlerts(db, a), []);
});

test("donors who are still waiting get no alerts", async () => {
  const donor = await registered(1);
  await sendAlert(db, a, { ...alert, bloodGroup: "A+" });
  await donate(b, { sex: "female", bloodGroup: "A+" });
  assert.deepEqual(await listDonorAlerts(db, donor), []);
});
