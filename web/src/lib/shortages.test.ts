import assert from "node:assert/strict";
import { test } from "node:test";
import type { HospitalStock } from "./blood-bank.ts";
import { BLOOD_GROUPS, type Stock } from "./blood-groups.ts";
import { findShortages } from "./shortages.ts";

let id = 0;
/** Every blood group has plenty except A+, which has `bags`. */
function hospital(name: string, bags: number, city = "X"): HospitalStock {
  const stock = Object.fromEntries(BLOOD_GROUPS.map((group) => [group, 9])) as Stock;
  return { id: ++id, kind: "hospital", name, city, wallet: "", stock: { ...stock, "A+": bags } };
}
const later = (hospitals: HospitalStock[], ...bags: number[]) =>
  hospitals.map((h, i) => ({ ...h, stock: { ...h.stock, "A+": bags[i] } }));

test("enough blood everywhere gives no warnings", () => {
  const now = [hospital("A", 3), hospital("B", 5)];
  assert.deepEqual(findShortages(now, now), []);
  assert.deepEqual(findShortages([], []), []);
});

test("bags move from the same city first and never leave the giver low", () => {
  const now = [hospital("Low", 0, "X"), hospital("Far", 9, "Y"), hospital("Near", 5, "x")];
  const [warning] = findShortages(now, now);
  assert.equal(warning.level, "uneven");
  assert.deepEqual(warning.moves, [
    { from: "Near", to: "Low", bags: 2 },
    { from: "Far", to: "Low", bags: 1 },
  ]);
  assert.equal(warning.missing, 0);
});

test("spare bags are counted once and the emptiest hospital comes first", () => {
  const now = [hospital("Two", 2), hospital("Zero", 0), hospital("Giver", 5)];
  const [warning] = findShortages(now, now);
  assert.equal(warning.level, "short");
  assert.deepEqual(warning.moves, [{ from: "Giver", to: "Zero", bags: 2 }]);
  assert.equal(warning.missing, 2);
});

test("bags about to expire give an early warning", () => {
  const now = [hospital("A", 4), hospital("B", 4)];
  const [warning] = findShortages(now, later(now, 1, 4));
  assert.equal(warning.level, "soon");
  assert.deepEqual(warning.low, [{ name: "A", bags: 1 }]);
  assert.equal(warning.expiring, 3);
});

test("the most serious blood group is listed first", () => {
  const now = [hospital("A", 2)];
  now[0].stock["O-"] = 0;
  const warnings = findShortages(now, now);
  assert.deepEqual(warnings.map(({ group, level }) => [group, level]), [["O-", "none"], ["A+", "short"]]);
});
