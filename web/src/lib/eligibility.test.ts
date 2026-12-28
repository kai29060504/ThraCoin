import assert from "node:assert/strict";
import { test } from "node:test";
import { hasWaitedLongEnough, nextDonationDate, type Sex } from "./eligibility.ts";

const last = new Date("2026-01-01T00:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;

const cases: [Sex, number][] = [
  ["male", 90],
  ["female", 120],
];

for (const [sex, days] of cases) {
  test(`${sex} donors wait ${days} days`, () => {
    const allowed = new Date(last.getTime() + days * DAY_MS);
    assert.deepEqual(nextDonationDate(sex, last), allowed);
    assert.equal(hasWaitedLongEnough(sex, last, new Date(allowed.getTime() - 1)), false);
    assert.equal(hasWaitedLongEnough(sex, last, allowed), true);
  });

  test(`first-time ${sex} donors have no wait`, () => {
    assert.equal(nextDonationDate(sex, null), null);
    assert.equal(hasWaitedLongEnough(sex, null), true);
  });
}
