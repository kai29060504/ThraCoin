import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { getReward, listBags, listHospitalStock, markBagUsed, recordDonation, recordTestResult } from "./blood-bank.ts";
import { correctBloodGroup, listCorrections } from "./corrections.ts";
import { openDb } from "./db.ts";
import { deferDonor, liftDeferral, listDeferrals, listKnownDonors } from "./deferrals.ts";
import {
  confirmedId,
  correctId,
  donorIdCode,
  findDonorById,
  moveDonor,
} from "./donor-id.ts";
import {
  currentDeferral,
  disputeDonation,
  findDonor,
  listOffers,
  listOwnDonations,
  offerDonation,
  ownOffer,
  registerDonor,
  removeOffer,
  updateDonor,
  waitingUntil,
} from "./donors.ts";
import { BLOOD_GROUPS, redCellDonors, type BloodGroup } from "./blood-groups.ts";
import {
  alertEmails,
  answerAlert,
  closeAlert,
  findBlood,
  listDonorAlerts,
  listSentAlerts,
  sendAlert,
} from "./find-blood.ts";
import { InputError } from "./input.ts";
import {
  addOrganization,
  getOrganization,
  listOrganizations,
  removeOrganization,
} from "./organizations.ts";
import { cancelTransfer, listTransfers, receiveBag, sendBag } from "./transfers.ts";
import { seedDemoData } from "./seed.ts";
import { monthlyTotals } from "./trends.ts";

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

/** Records a donation whose bag is still waiting for its lab tests. */
function donateUntested(hospital: number, changes: Partial<Parameters<typeof recordDonation>[2]> = {}, now = new Date()) {
  const input = {
    donorName: "Test Donor",
    wallet: wallet(1),
    sex: "male",
    bloodGroup: "O-",
    bagNumber: "BAG-1",
    expiresOn: dateIn(35, now),
    healthChecked: true,
    idNumber: `ID-${(changes.wallet ?? wallet(1)).slice(-8)}`, // Each wallet is another person.
    ...changes,
  };
  return recordDonation(db, hospital, input, now);
}
async function donate(...args: Parameters<typeof donateUntested>) {
  const reward = await donateUntested(...args);
  await db.query("update donations set test_status = 'passed' where chain_id = $1", [reward.chainId]);
  return reward;
}
/** An AB+ patient can receive any red cells. */
const use = (patientId: string, patientGroup = "AB+") => ({ patientId, patientGroup, crossMatched: true });
const stockOf = async (id: number) =>
  (await listHospitalStock(db)).find((hospital) => hospital.id === id)?.stock;

before(async () => {
  db = await openDb();
});
after(() => db.close());
beforeEach(async () => {
  await db.exec("truncate transfers, id_corrections, group_corrections, blood_requests, deferrals, offers, donations, donors, organizations restart identity cascade");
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
  await markBagUsed(db, a, bag.id, use("P-7"));
  assert.equal((await stockOf(a))?.["O-"], 0);
  const [used] = await listBags(db, a);
  assert.equal(used.status, "used");
  assert.equal(used.patientId, "P-7");
  await rejects(markBagUsed(db, a, bag.id, use("P-8")), /not available/);
});

test("a hospital cannot see or use another hospital's bags", async () => {
  await donate(a);
  const [bag] = await listBags(db, a);
  assert.deepEqual(await listBags(db, b), []);
  await rejects(markBagUsed(db, b, bag.id, use("P-1")), /not available/);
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
  await rejects(markBagUsed(db, a, bag.id, use("P-1")), /not available/);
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
  await rejects(markBagUsed(db, a, bag.id, use("P-1")), /not available/);
  await rejects(removeOrganization(db, a), /already removed/);
  await addOrganization(db, "hospital", { name: "A", city: "X", wallet: wallet(100) });
});

test("demo data is added once, and only to an empty database", async () => {
  await seedDemoData(db);
  assert.equal((await listHospitalStock(db)).length, 2);

  await db.exec("truncate transfers, id_corrections, group_corrections, deferrals, blood_requests, offers, donations, donors, organizations restart identity cascade");
  await seedDemoData(db);
  await seedDemoData(db);
  const hospitals = await listHospitalStock(db);
  assert.equal(hospitals.length, 3);
  assert.equal(hospitals.find((h) => h.name === "Demo City Hospital")?.stock["O+"], 12);
  // Used bags from earlier months fill the ministry's charts, and are not stock.
  const months = await monthlyTotals(db);
  assert.equal(months.reduce((sum, month) => sum + month.donations, 0), 91 + 91 + 80);
  assert.equal(months.reduce((sum, month) => sum + month.used, 0), 91 + 80);
});

const details = {
  name: "Reg Donor",
  sex: "female",
  bloodGroup: "A+",
  city: "X",
  phone: "+100 555 0100",
  email: "",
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
  assert.equal((await ownOffer(db, donor.id))?.hospital, "B");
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
  await markBagUsed(db, a, bag.id, use("SECRET-PATIENT"));
  const donor = (await findDonor(db, wallet(1)))!;
  const [own] = await listOwnDonations(db, donor.id);
  assert.deepEqual(Object.keys(own).sort(), ["chainId", "disputed", "donatedOn", "hospital", "id", "used"]);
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
  const [unsuitable] = await listSentAlerts(db, a);
  await rejects(answerAlert(db, donor, unsuitable.id), /no longer matches/);

  await sendAlert(db, a, { ...alert, bloodGroup: "AB+" });
  const [shown] = await listDonorAlerts(db, donor);
  assert.deepEqual(Object.keys(shown).sort(), ["city", "hospital", "id", "message", "urgency"]);
  await answerAlert(db, donor, shown.id);
  assert.equal((await listOffers(db, a))[0].answeredAlert, true);
  assert.deepEqual(await listOffers(db, b), []);
  assert.equal((await listSentAlerts(db, a))[0].replies, 1);
});

test("alerts can be closed only by their hospital, expire, and are not repeated", async () => {
  const donor = await registered(1);
  await sendAlert(db, a, { ...alert, bloodGroup: "A+" });
  await rejects(sendAlert(db, a, { ...alert, bloodGroup: "A+" }), /already have an open/);
  const [open] = await listSentAlerts(db, a);
  await rejects(closeAlert(db, b, open.id), /already closed/);
  await closeAlert(db, a, open.id);
  assert.deepEqual(await listDonorAlerts(db, donor), []);

  await sendAlert(db, a, { ...alert, bloodGroup: "A+" });
  await db.exec("update blood_requests set created_at = now() - interval '8 days'");
  assert.deepEqual(await listDonorAlerts(db, donor), []);
  assert.deepEqual(await listSentAlerts(db, a), []);
});

test("donors who are still waiting get no alerts", async () => {
  const donor = await registered(1);
  await sendAlert(db, a, { ...alert, bloodGroup: "A+" });
  await donate(b, { sex: "female", bloodGroup: "A+" });
  assert.deepEqual(await listDonorAlerts(db, donor), []);
});

test("a donor can correct their details, but not a tested blood group", async () => {
  const donor = await registered(1);
  const changes = { bloodGroup: "B+", city: "Z", phone: "+100 555 0199", email: " d@example.com " };
  await updateDonor(db, donor.id, changes);
  const changed = (await findDonor(db, wallet(1)))!;
  assert.deepEqual(
    [changed.bloodGroup, changed.city, changed.phone, changed.email],
    ["B+", "Z", "+100 555 0199", "d@example.com"],
  );
  await rejects(updateDonor(db, donor.id, { ...changes, email: "nonsense" }), /valid email/);
  await rejects(updateDonor(db, donor.id, { ...changes, bloodGroup: "C+" }), /blood group/);

  await donate(a, { sex: "female", bloodGroup: "B+" });
  await rejects(updateDonor(db, donor.id, { ...changes, bloodGroup: "A+" }), /no longer be changed/);
  await updateDonor(db, donor.id, { ...changes, bloodGroup: "", email: "" });
  const after = (await findDonor(db, wallet(1)))!;
  assert.deepEqual([after.bloodGroup, after.email], ["B+", null]);
});

test("alert emails go only to suitable donors who asked for them and can give now", async () => {
  const add = (n: number, bloodGroup: string, email: string) =>
    registerDonor(db, wallet(n), { ...details, bloodGroup, email });
  await add(1, "O-", "one@example.com");
  await add(2, "A+", "two@example.com");
  await add(3, "A+", "");
  await add(4, "B+", "four@example.com");
  await add(5, "A+", "TWO@example.com"); // The same address gets one email.
  // Hospital alerts use the patient's group. Ministry alerts name the donors' own group.
  assert.deepEqual((await alertEmails(db, a, "A+")).sort(), ["one@example.com", "two@example.com"]);
  assert.deepEqual(await alertEmails(db, null, "A+"), ["two@example.com"]);
  await donate(a, { sex: "female", bloodGroup: "O-" });
  assert.deepEqual(await alertEmails(db, a, "A+"), ["two@example.com"]);
});

test("hospitals never see a donor's email address", async () => {
  await registerDonor(db, wallet(1), { ...details, email: "d@example.com" });
  await offerDonation(db, (await findDonor(db, wallet(1)))!, a);
  assert.equal(JSON.stringify(await listOffers(db, a)).includes("example.com"), false);
});

test("the ministry alerts one blood group, and the donor chooses the hospital", async () => {
  const donor = await registered(1); // A+
  const shortage = { ...alert, bags: null };
  await sendAlert(db, null, { ...shortage, bloodGroup: "AB+" }); // A+ blood is not AB+ stock.
  assert.deepEqual(await listDonorAlerts(db, donor), []);
  await sendAlert(db, null, { ...shortage, bloodGroup: "A+" });
  await rejects(sendAlert(db, null, { ...shortage, bloodGroup: "A+" }), /already have an open/);
  await sendAlert(db, a, { ...alert, bloodGroup: "A+" }); // A hospital can still send its own.

  const shown = (await listDonorAlerts(db, donor)).find((found) => found.hospital === null)!;
  await rejects(answerAlert(db, donor, shown.id), /Choose a hospital/);
  await answerAlert(db, donor, shown.id, b);
  assert.equal((await listOffers(db, b))[0].answeredAlert, true);
  assert.deepEqual(await listOffers(db, a), []);
  assert.equal((await listSentAlerts(db, null)).find((s) => s.id === shown.id)?.replies, 1);

  await rejects(closeAlert(db, a, shown.id), /already closed/);
  await closeAlert(db, null, shown.id);
  assert.equal((await listSentAlerts(db, null)).length, 1);
});

test("a donor cannot redirect a hospital's own alert", async () => {
  const donor = await registered(1);
  await sendAlert(db, a, { ...alert, bloodGroup: "A+" });
  const [shown] = await listDonorAlerts(db, donor);
  await answerAlert(db, donor, shown.id, b);
  assert.equal((await ownOffer(db, donor.id))?.hospital, "A");
});

test("alerts from a removed hospital disappear", async () => {
  const donor = await registered(1);
  await sendAlert(db, a, { ...alert, bloodGroup: "A+" });
  await removeOrganization(db, a);
  assert.deepEqual(await listDonorAlerts(db, donor), []);
});

test("a database from before ministry alerts and emails is upgraded", async () => {
  await db.exec(`alter table donors drop column email;
    alter table blood_requests alter column hospital_id set not null, alter column bags set not null`);
  const { SCHEMA } = await import("./db.ts");
  await db.exec(SCHEMA);
  await sendAlert(db, null, { ...alert, bags: null });
  assert.equal((await registered(1)).email, null);
});

for (const [urgency, hours] of [["now", 6], ["today", 24], ["week", 168]] as const) {
  test(`an alert for "${urgency}" disappears after ${hours} hours`, async () => {
    const donor = await registered(1);
    await sendAlert(db, a, { ...alert, urgency, bloodGroup: "A+" });
    const [sent] = await listDonorAlerts(db, donor);
    const age = (minutes: number) =>
      db.query("update blood_requests set created_at = now() - $1::int * interval '1 minute'", [minutes]);

    await age(hours * 60 - 5);
    assert.equal((await listDonorAlerts(db, donor)).length, 1);
    await age(hours * 60 + 5);
    assert.deepEqual(await listDonorAlerts(db, donor), []);
    assert.deepEqual(await listSentAlerts(db, a), []);
    await rejects(answerAlert(db, donor, sent.id), /closed/);
    // The hospital can ask again without closing the old one.
    await sendAlert(db, a, { ...alert, urgency, bloodGroup: "A+" });
  });
}

test("a bag is stock only after it passes its lab tests", async () => {
  await donateUntested(a);
  const [bag] = await listBags(db, a);
  assert.equal(bag.status, "testing");
  assert.equal((await stockOf(a))?.["O-"], 0);
  await rejects(markBagUsed(db, a, bag.id, use("P-1")), /not available/);
  await rejects(recordTestResult(db, b, bag.id, true), /already has a result/);

  await recordTestResult(db, a, bag.id, true);
  assert.equal((await listBags(db, a))[0].status, "available");
  assert.equal((await stockOf(a))?.["O-"], 1);
  await rejects(recordTestResult(db, a, bag.id, true), /already has a result/);
  await markBagUsed(db, a, bag.id, use("P-1"));
  await rejects(recordTestResult(db, a, bag.id, false), /was used/);
});

test("a rejected bag never comes back, and the donor is not told by the website", async () => {
  await donateUntested(a);
  const [bag] = await listBags(db, a);
  const donor = (await findDonor(db, wallet(1)))!;
  const before = await listOwnDonations(db, donor.id);
  await recordTestResult(db, a, bag.id, false);
  assert.equal((await listBags(db, a))[0].status, "rejected");
  assert.equal((await stockOf(a))?.["O-"], 0);
  await rejects(recordTestResult(db, a, bag.id, true), /already has a result/);
  await rejects(markBagUsed(db, a, bag.id, use("P-1")), /not available/);
  assert.deepEqual(await listOwnDonations(db, donor.id), before);
});

test("a bag in stock can still be rejected", async () => {
  await donate(a);
  const [bag] = await listBags(db, a);
  await recordTestResult(db, a, bag.id, false);
  assert.equal((await stockOf(a))?.["O-"], 0);
});

test("an untested bag expires like any other", async () => {
  const then = daysAgo(40);
  await donateUntested(a, { expiresOn: dateIn(35, then) }, then);
  assert.equal((await listBags(db, a))[0].status, "expired");
});

test("after the upgrade, old real bags need a result and demo bags do not", async () => {
  await donate(a);
  await donate(a, { wallet: wallet(2), bagNumber: "BAG-2" });
  await db.exec("update donations set chain_id = null where bag_number = 'BAG-2'");
  await db.exec("alter table donations drop column test_status, drop column tested_at");
  const { SCHEMA } = await import("./db.ts");
  await db.exec(SCHEMA);
  await seedDemoData(db);
  const status = Object.fromEntries((await listBags(db, a)).map((x) => [x.bagNumber, x.status]));
  assert.deepEqual(status, { "BAG-1": "testing", "BAG-2": "available" });
});

test("a donation needs a completed health check", async () => {
  await rejects(donate(a, { healthChecked: false }), /health check/);
  assert.deepEqual(await listBags(db, a), []);
});

test("a deferred donor gets no alerts or emails and cannot donate at any hospital", async () => {
  await registerDonor(db, wallet(1), { ...details, email: "d@example.com" });
  const donor = (await findDonor(db, wallet(1)))!;
  await sendAlert(db, a, { ...alert, bloodGroup: "A+" });
  const [shown] = await listDonorAlerts(db, donor);
  await offerDonation(db, donor, a);
  await deferDonor(db, a, donor.id, dateIn(30));

  assert.deepEqual(await listOffers(db, a), []);
  assert.deepEqual(await listDonorAlerts(db, donor), []);
  assert.deepEqual(await alertEmails(db, a, "A+"), []);
  assert.equal((await findBlood(db, (await getOrganization(db, a))!, "A+")).donors, 0);
  await rejects(answerAlert(db, donor, shown.id), /no longer matches/);
  await rejects(offerDonation(db, donor, b), /can't donate until/);
  await rejects(donate(b, { sex: "female", bloodGroup: "A+" }), /can't donate until/);
  assert.deepEqual(await currentDeferral(db, donor.id), { until: dateIn(30), hospital: "A" });

  // It ends by itself on the chosen day.
  await db.exec("update deferrals set until = current_date");
  assert.equal(await currentDeferral(db, donor.id), null);
  assert.equal((await listDonorAlerts(db, donor)).length, 1);
  assert.deepEqual(await alertEmails(db, a, "A+"), ["d@example.com"]);
  await donate(b, { sex: "female", bloodGroup: "A+" });
});

test("a permanent deferral lasts until its own hospital ends it", async () => {
  const donor = await registered(1);
  await offerDonation(db, donor, a);
  await deferDonor(db, a, donor.id, null);
  await rejects(offerDonation(db, donor, b), /can't donate\.$/);
  const [own] = await listDeferrals(db, a);
  assert.equal(own.until, null);
  assert.deepEqual(await listDeferrals(db, b), []);
  await rejects(liftDeferral(db, b, own.id), /already ended/);
  await liftDeferral(db, a, own.id);
  await offerDonation(db, donor, b);
});

test("hospitals defer only their own donors, and the longest deferral counts", async () => {
  const donor = await registered(1);
  await rejects(deferDonor(db, a, donor.id, null), /donor of this hospital/);
  assert.deepEqual(await listKnownDonors(db, a), []);
  await donate(a, { sex: "female", bloodGroup: "A+" });
  await donate(b, { sex: "female", bloodGroup: "A+" }, new Date(Date.now() + 130 * DAY));
  for (const bad of ["", "nonsense", dateIn(0), dateIn(5000)]) {
    await rejects(deferDonor(db, a, donor.id, bad), /Choose a date/);
  }
  await deferDonor(db, a, donor.id, null);
  await deferDonor(db, b, donor.id, dateIn(10));
  assert.equal((await currentDeferral(db, donor.id))?.until, null);
  // A new decision replaces the same hospital's old one.
  await deferDonor(db, a, donor.id, dateIn(5));
  assert.equal((await listDeferrals(db, a)).length, 1);
  assert.equal((await currentDeferral(db, donor.id))?.until, dateIn(10));
});

test("a bag is used only for a patient it suits, after a cross-match", async () => {
  await donate(a, { bloodGroup: "A+" });
  const [bag] = await listBags(db, a);
  await rejects(markBagUsed(db, a, bag.id, use("P-1", "O-")), /A\+ blood does not suit a patient with O-/);
  await rejects(markBagUsed(db, a, bag.id, use("P-1", "A-")), /does not suit/);
  await rejects(markBagUsed(db, a, bag.id, use("P-1", "")), /blood group/);
  await rejects(markBagUsed(db, a, bag.id, { ...use("P-1"), crossMatched: false }), /cross-match/);
  assert.equal((await listBags(db, a))[0].status, "available");
  await markBagUsed(db, a, bag.id, use("P-1", "A+"));
  assert.equal((await listBags(db, a))[0].patientGroup, "A+");
});

test("a corrected blood group sends every unused bag back for testing", async () => {
  const later = new Date(Date.now() - 5 * DAY);
  await donate(a, { bloodGroup: "A+" }, daysAgo(100));
  await db.exec("update donations set used_at = now(), patient_id = 'P-1'");
  await donate(b, { bloodGroup: "A+", bagNumber: "BAG-2" }, later);
  const donor = (await findDonor(db, wallet(1)))!;
  const change = { bloodGroup: "O-", reason: "retest" };

  await rejects(correctBloodGroup(db, a, donor.id, { ...change, reason: "" }), /reason/);
  await rejects(correctBloodGroup(db, a, donor.id, { ...change, bloodGroup: "A+" }), /already A\+/);
  assert.deepEqual(await correctBloodGroup(db, a, donor.id, change), { recheck: 1, used: 1 });

  assert.equal((await findDonor(db, wallet(1)))?.bloodGroup, "O-");
  const [other] = await listBags(db, b);
  assert.deepEqual([other.status, other.bloodGroup], ["testing", "O-"]);
  assert.equal((await stockOf(b))?.["O-"], 0);
  await recordTestResult(db, b, other.id, true);
  assert.equal((await stockOf(b))?.["O-"], 1);

  // Each hospital sees only its own bags.
  const [atA] = await listCorrections(db, a);
  assert.deepEqual([atA.oldGroup, atA.newGroup, atA.hospital], ["A+", "O-", "A"]);
  assert.deepEqual(atA.bags, [{ bagNumber: "BAG-1", used: true }]);
  assert.deepEqual((await listCorrections(db, b))[0].bags, [{ bagNumber: "BAG-2", used: false }]);
});

test("a correction never brings a rejected bag back", async () => {
  await donate(a);
  const [bag] = await listBags(db, a);
  await recordTestResult(db, a, bag.id, false);
  const donor = (await findDonor(db, wallet(1)))!;
  await correctBloodGroup(db, a, donor.id, { bloodGroup: "A+", reason: "typing" });
  assert.equal((await listBags(db, a))[0].status, "rejected");
});

test("only a hospital that knows the donor can correct a tested blood group", async () => {
  const donor = await registered(1); // A+
  const change = { bloodGroup: "B+", reason: "retest" };
  await rejects(correctBloodGroup(db, a, donor.id, change), /donor of this hospital/);
  await offerDonation(db, donor, a);
  await rejects(correctBloodGroup(db, a, donor.id, change), /no donations yet/);
  await donate(a, { sex: "female", bloodGroup: "A+" });
  await rejects(correctBloodGroup(db, b, donor.id, change), /donor of this hospital/);
  assert.deepEqual(await listCorrections(db, a), []);
});

test("one ID card fits only one donor, even with a new wallet", async () => {
  const idNumber = "1010-5 abc";
  await donate(a, { idNumber }, daysAgo(200));
  const second = { wallet: wallet(2), bagNumber: "BAG-2" };
  // The same card in another style, at another hospital.
  await rejects(donate(b, { ...second, idNumber: "10105ABC" }), /belongs to a donor with another wallet/);
  assert.equal(await findDonor(db, wallet(2)), null); // Nothing is left behind.
  await rejects(donate(b, { bagNumber: "BAG-2", idNumber: "999999" }), /does not match this wallet/);
  await rejects(donate(b, { bagNumber: "BAG-2", idNumber: "12" }), /full ID card number/);
  await donate(b, { bagNumber: "BAG-2", idNumber });
});

test("a blocked person cannot come back with another wallet", async () => {
  const donor = await registered(1);
  await offerDonation(db, donor, a);
  await correctId(db, a, donor.id, "555555");
  await deferDonor(db, a, donor.id, null);
  await registered(2);
  await rejects(
    donate(b, { wallet: wallet(2), sex: "female", bloodGroup: "A+", idNumber: "555555" }),
    /another wallet/,
  );
});

test("the ID number is never stored, and its code depends on the secret key", async () => {
  await donate(a, { idNumber: "SECRET123" });
  const { rows } = await db.query("select * from donors");
  assert.equal(JSON.stringify(rows).includes("SECRET123"), false);
  const code = donorIdCode("SECRET123");
  process.env.DONOR_ID_KEY = "another key";
  assert.notEqual(donorIdCode("SECRET123"), code);
  delete process.env.DONOR_ID_KEY;
  assert.throws(() => confirmedId("SECRET123", "SECRET124"), /not the same/);
});

test("a hospital can correct a wrongly typed ID card, but not take another donor's", async () => {
  await donate(a, { idNumber: "111111" });
  await donate(a, { wallet: wallet(2), bagNumber: "BAG-2", idNumber: "222222" });
  const donor = (await findDonor(db, wallet(1)))!;
  await rejects(correctId(db, b, donor.id, "333333"), /donor of this hospital/);
  await rejects(correctId(db, a, donor.id, "222222"), /another wallet/);
  await rejects(correctId(db, a, donor.id, "111111"), /already/);
  await correctId(db, a, donor.id, "333333");
  const { rows } = await db.query("select donor_id from id_corrections");
  assert.deepEqual(rows, [{ donor_id: donor.id }]);
  await donate(a, { wallet: wallet(3), bagNumber: "BAG-3", idNumber: "111111" });
});

test("an alert stops when enough donors reply, and still counts those who donated", async () => {
  // 1 bag needs 2 replies.
  await sendAlert(db, a, { ...alert, bags: 1, bloodGroup: "A+" });
  const people = [await registered(1), await registered(2), await registered(3)];
  const [{ id }] = await listDonorAlerts(db, people[0]);
  const state = async () => {
    const [sent] = await listSentAlerts(db, a);
    return [sent.replies, sent.enough, (await listDonorAlerts(db, people[2])).length];
  };
  await answerAlert(db, people[0], id);
  assert.deepEqual(await state(), [1, 2, 1]);
  await answerAlert(db, people[1], id);
  assert.deepEqual(await state(), [2, 2, 0]);
  await rejects(answerAlert(db, people[2], id), /has enough donors/);

  await donate(a, { sex: "female", bloodGroup: "A+" });
  assert.deepEqual(await state(), [2, 2, 0]);
  // Someone who does not come makes room for another donor.
  await rejects(removeOffer(db, b, people[1].id), /already gone/);
  await removeOffer(db, a, people[1].id);
  assert.deepEqual(await state(), [1, 2, 1]);
  await answerAlert(db, people[2], id);
});

test("a donation at another hospital does not count for the alert", async () => {
  await sendAlert(db, a, { ...alert, bags: 1, bloodGroup: "A+" });
  const donor = await registered(1);
  await answerAlert(db, donor, (await listDonorAlerts(db, donor))[0].id);
  await donate(b, { sex: "female", bloodGroup: "A+" });
  assert.equal((await listSentAlerts(db, a))[0].replies, 0);
});

test("a bag on the way is nobody's stock, and joins the other hospital when it arrives", async () => {
  await donate(a);
  await donate(b, { wallet: wallet(2) }); // The same bag number is no problem.
  const [bag] = await listBags(db, a);
  const counts = async () => [(await stockOf(a))?.["O-"], (await stockOf(b))?.["O-"]];
  await sendBag(db, a, bag.id, b);
  assert.deepEqual(await counts(), [0, 1]);
  assert.equal((await listBags(db, a))[0].status, "moving");
  await rejects(sendBag(db, a, bag.id, b), /Only usable bags/);
  for (const hospital of [a, b]) {
    await rejects(markBagUsed(db, hospital, bag.id, use("P-1")), /not available/);
    await rejects(recordTestResult(db, hospital, bag.id, false), /not here/);
  }

  const [transfer] = await listTransfers(db, b);
  assert.deepEqual([transfer.incoming, transfer.hospital], [true, "A"]);
  await rejects(receiveBag(db, a, transfer.id, true), /no longer on its way/);
  await receiveBag(db, b, transfer.id, true);
  await rejects(cancelTransfer(db, a, transfer.id), /already arrived/);
  assert.deepEqual(await counts(), [0, 2]);
  assert.deepEqual(await listTransfers(db, a), []);

  await rejects(markBagUsed(db, a, bag.id, use("P-1")), /not available/);
  await markBagUsed(db, b, bag.id, use("SECRET-PATIENT"));
  const [atA] = await listBags(db, a);
  const atB = (await listBags(db, b)).find((found) => found.id === bag.id)!;
  // The donor stays with A, and the patient with B.
  assert.deepEqual([atA.status, atA.sentTo, atA.donorName, atA.patientId], ["sent", "B", "Test Donor", null]);
  assert.deepEqual([atB.status, atB.from, atB.donorName, atB.chainId], ["used", "A", null, null]);
  assert.match((await getReward(db, a, bag.id)).chainId, /^0x/);
  await rejects(getReward(db, b, bag.id), /no reward/);
});

test("a transfer can be cancelled, and a damaged bag is rejected", async () => {
  await donate(a);
  const [bag] = await listBags(db, a);
  await sendBag(db, a, bag.id, b);
  await rejects(cancelTransfer(db, b, (await listTransfers(db, a))[0].id), /already arrived/);
  await cancelTransfer(db, a, (await listTransfers(db, a))[0].id);
  assert.equal((await stockOf(a))?.["O-"], 1);
  await sendBag(db, a, bag.id, b);
  await receiveBag(db, b, (await listTransfers(db, b))[0].id, false);
  assert.equal((await listBags(db, b))[0].status, "rejected");
  assert.deepEqual([(await stockOf(a))?.["O-"], (await stockOf(b))?.["O-"]], [0, 0]);
});

test("only usable bags can be sent, and only to another active hospital", async () => {
  await donateUntested(a);
  const [bag] = await listBags(db, a);
  await rejects(sendBag(db, a, bag.id, b), /Only usable bags/);
  await recordTestResult(db, a, bag.id, true);
  await rejects(sendBag(db, b, bag.id, a), /Only usable bags/);
  await rejects(sendBag(db, a, bag.id, a), /another hospital/);
  await removeOrganization(db, b);
  await rejects(sendBag(db, a, bag.id, b), /another hospital/);
});

test("a blood group correction reaches the hospital that has the bag", async () => {
  await donate(a);
  const [bag] = await listBags(db, a);
  await sendBag(db, a, bag.id, b);
  const donor = (await findDonor(db, wallet(1)))!;
  await correctBloodGroup(db, a, donor.id, { bloodGroup: "A+", reason: "retest" });
  await receiveBag(db, b, (await listTransfers(db, b))[0].id, true);
  assert.equal((await listBags(db, b))[0].status, "testing");
  const [seen] = await listCorrections(db, b);
  assert.deepEqual([seen.donor, seen.bags.length], [null, 1]);
  assert.equal((await listCorrections(db, a))[0].donor, "Test Donor");
  await recordTestResult(db, b, bag.id, true);
  assert.equal((await stockOf(b))?.["A+"], 1);
});

test("a disputed donation no longer counts for the donor, and its bag leaves the stock", async () => {
  await donate(a);
  await donate(a, { wallet: wallet(2), bagNumber: "BAG-2" });
  const donor = (await findDonor(db, wallet(1)))!;
  const other = (await findDonor(db, wallet(2)))!;
  const bag = (await listBags(db, a)).find((found) => found.bagNumber === "BAG-1")!;
  await rejects(disputeDonation(db, other.id, bag.id), /not in your list/);
  assert.notEqual(await waitingUntil(db, donor), null);
  await disputeDonation(db, donor.id, bag.id);
  await rejects(disputeDonation(db, donor.id, bag.id), /not in your list/);

  assert.equal(await waitingUntil(db, donor), null);
  assert.equal((await stockOf(a))?.["O-"], 1);
  const after = (await listBags(db, a)).find((found) => found.id === bag.id)!;
  assert.deepEqual([after.status, after.disputed], ["testing", true]);
  await rejects(getReward(db, a, bag.id), /no reward/);
});

test("disputing never revives a rejected bag or changes a used one", async () => {
  await donate(a);
  await donate(a, { wallet: wallet(2), bagNumber: "BAG-2" });
  for (const bag of await listBags(db, a)) {
    if (bag.bagNumber === "BAG-1") await recordTestResult(db, a, bag.id, false);
    else await markBagUsed(db, a, bag.id, use("P-1"));
  }
  for (const bag of await listBags(db, a)) {
    const donor = (await findDonor(db, wallet(bag.bagNumber === "BAG-1" ? 1 : 2)))!;
    await disputeDonation(db, donor.id, bag.id);
  }
  assert.deepEqual((await listBags(db, a)).map((bag) => bag.status).sort(), ["rejected", "used"]);
});

test("a donor who lost their wallet keeps their records in the new one", async () => {
  await donate(a, { idNumber: "777777" });
  const donor = await findDonorById(db, "777777");
  assert.deepEqual([donor.wallet, donor.name], [wallet(1), "Test Donor"]);
  await rejects(findDonorById(db, "888888"), /No donor has this ID/);

  // Wallets of a hospital, of the donor and of another real donor are refused.
  await donate(a, { wallet: wallet(2), bagNumber: "BAG-2" });
  for (const used of [100, 1, 2]) {
    await rejects(moveDonor(db, donor.id, wallet(used)), /already in use/);
  }
  // An empty registration with the new wallet is replaced.
  await offerDonation(db, await registered(3), a);
  await db.query("insert into sessions values ('t', $1, now() + interval '1 hour')", [wallet(1)]);
  await moveDonor(db, donor.id, wallet(3));
  assert.equal(await findDonor(db, wallet(1)), null);
  const moved = (await findDonor(db, wallet(3)))!;
  assert.deepEqual([moved.id, moved.name], [donor.id, "Test Donor"]);
  assert.notEqual(await waitingUntil(db, moved), null);
  assert.deepEqual((await db.query("select 1 from sessions where wallet = $1", [wallet(1)])).rows, []);
});
