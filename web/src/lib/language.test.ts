import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { DZONGKHA } from "./dz.ts";
import { translator } from "./language.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const pages = (folder: string): string[] =>
  readdirSync(new URL(`../${folder}`, import.meta.url), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => read(`${folder}/${name.replaceAll("\\", "/")}`));

test("a text without a translation stays in English", () => {
  assert.equal(translator("dz")("Not translated"), "Not translated");
  assert.equal(translator("en")("Save"), "Save");
  assert.equal(translator("dz")("Save"), DZONGKHA["Save"]);
});

test("every translated text is still on the website", () => {
  const source = [...pages("app"), ...pages("components")].join("\n").replace(/\s+/g, " ");
  assert.deepEqual(Object.keys(DZONGKHA).filter((text) => !source.includes(text)), []);
});

// Remove one from this list only when a fluent speaker has translated it.
const HEALTH_TEXTS = [
  "Can I donate?",
  "How often can I donate?",
  "You can donate now",
  "You can’t donate now",
  "Yes, I donated",
  "This wasn’t me",
  "Is it urgent?",
  "I am 18 or older, and I agree to share these details with the hospital I chose.",
  "Not for emergencies. If someone needs blood urgently, call a hospital.",
];
test("consent and health texts are not translated by accident", () => {
  assert.deepEqual(HEALTH_TEXTS.filter((text) => text in DZONGKHA), []);
});
