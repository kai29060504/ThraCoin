import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { standardMessage, MINISTRY_MESSAGE } from "./blood-groups.ts";
import { DZONGKHA, DZONGKHA_SAFETY } from "./dz.ts";
import { plainDigits } from "./input.ts";
import { isStaffPage, translator } from "./language.ts";

const dz = translator("dz");
const all = Object.entries({ ...DZONGKHA, ...DZONGKHA_SAFETY });

test("a text without a translation stays in English", () => {
  assert.equal(dz("Not translated"), "Not translated");
  assert.equal(translator("en")("Save"), "Save");
  assert.equal(dz("Save"), DZONGKHA["Save"]);
});

test("changing parts keep their value, and are translated if they are words", () => {
  assert.equal(dz("You need 7 more THRA"), DZONGKHA["You need {1} more THRA"].replace("{1}", "༧"));
  assert.equal(dz("City is required."), DZONGKHA["{1} is required."].replace("{1}", DZONGKHA["City"]));
  const visit = dz("Booked for 2027-01-07 at 09:30.");
  assert.ok(visit.includes("༢༠༢༧-༠༡-༠༧") && visit.includes("༠༩:༣༠"));
});

test("numbers are shown in Dzongkha, but not inside names", () => {
  assert.equal(dz("487421"), "༤༨༧༤༢༡");
  assert.equal(dz("10 THRA"), "༡༠ THRA");
  assert.equal(dz("2026-12-24 09:30 UTC"), "༢༠༢༦-༡༢-༢༤ ༠༩:༣༠ UTC");
  for (const name of ["Paracetamol 500 mg", "0x8ef8…24b9", "O-"]) assert.equal(dz(name), name);
  assert.ok(dz("Did you donate blood at Clinic 24?").includes("Clinic 24"));
  assert.equal(translator("en")("487421"), "487421");
  assert.equal(plainDigits("༤༨༧༤༢༡ 17"), "487421 17");
});

test("consent and health texts always show their English too", () => {
  assert.equal(dz("You can donate now"), `${DZONGKHA_SAFETY["You can donate now"]}\nYou can donate now`);
  const wait = "Thank you for donating. You can offer again from 2027-03-28.";
  assert.ok(dz(wait).endsWith(`\n${wait}`) && dz(wait) !== wait);
  assert.ok(dz(MINISTRY_MESSAGE).endsWith(`\n${MINISTRY_MESSAGE}`));
  for (const urgency of ["now", "today", "week"] as const) {
    const message = standardMessage("Hill Clinic", "Hilltown", urgency);
    assert.ok(dz(message).endsWith(`\n${message}`) && dz(message) !== message);
  }
  // The Dzongkha line has Dzongkha numbers, the English line keeps its own.
  assert.ok(dz(wait).startsWith("ཁྲག") && dz(wait).includes("༢༠༢༧-༠༣-༢༨") && dz(wait).includes("2027-03-28"));
  assert.deepEqual(Object.keys(DZONGKHA_SAFETY).filter((text) => text in DZONGKHA), []);
});

test("every translation is in Tibetan letters and keeps the changing parts", () => {
  const parts = (text: string) => (text.match(/\{\d\}/g) ?? []).sort();
  for (const [english, dzongkha] of all) {
    assert.deepEqual(parts(dzongkha), parts(english), english);
    assert.match(dzongkha, /[\u0F40-\u0FBC]/, english);
  }
});

test("every translated text is still on the website", () => {
  const root = new URL("../", import.meta.url);
  const source = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name) && !/dz\.ts$|\.test\.ts$/.test(name))
    .map((name) => readFileSync(new URL(name.replaceAll("\\", "/"), root), "utf8"))
    .join("\n")
    .replace(/\s+/g, " ");
  // The three standard alerts are built from pieces, and are checked above.
  const whole = all.filter(([english]) => !english.startsWith("{1} in {2} needs blood"));
  const missing = whole.flatMap(([english]) =>
    english.split(/\{\d\}/).filter((part) => !source.includes(part.trim())).map((part) => `${english} => ${part}`),
  );
  assert.deepEqual(missing, []);
});

test("staff pages stay in English", () => {
  assert.ok(isStaffPage("/hospital/find") && isStaffPage("/store") && isStaffPage("/ministry"));
  assert.ok(!isStaffPage("/donor") && !isStaffPage("/") && !isStaffPage("/stores"));
});
