import { DZONGKHA, DZONGKHA_SAFETY } from "./dz.ts";

export type Language = "en" | "dz";
export type Translate = (text: string) => string;
export const LANGUAGE_COOKIE = "thra_language";

// Hospital, store and ministry pages are only in English.
const STAFF_PAGES = ["/ministry", "/hospital", "/store"];
export const isStaffPage = (path: string) =>
  STAFF_PAGES.some((page) => path === page || path.startsWith(`${page}/`));

const ALL = new Map(Object.entries({ ...DZONGKHA, ...DZONGKHA_SAFETY }));

/** Texts with changing parts, such as "You need {1} more THRA". */
const PATTERNS = [...ALL.keys()].filter((english) => english.includes("{1}")).map((english) => {
  const literal = english.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
  return { english, find: new RegExp(`^${literal.replace(/\{\d\}/g, "(.+)")}$`) };
});

/** A number, a date, a time or an amount, and nothing else. */
const NUMBER = /^[#\d\s:.,–-]*\d[\d\s:.,–-]*(THRA|UTC)?$/;

/** 0 to 9 as ༠ to ༩. Leaves the {1} of a text with changing parts. */
const digits = (text: string) =>
  text.replace(/\{\d\}|\d/g, (found) =>
    found.length > 1 ? found : String.fromCharCode(0x0f20 + Number(found)),
  );

/** The changing part can be a number or a known word. A name stays as it was typed. */
const part = (text: string) => (NUMBER.test(text) ? digits(text) : (DZONGKHA[text] ?? text));

function toDzongkha(text: string): string {
  if (NUMBER.test(text)) return digits(text);
  let english = text;
  let parts: string[] = [];
  if (!ALL.has(text)) {
    for (const pattern of PATTERNS) {
      const found = pattern.find.exec(text);
      if (found) {
        english = pattern.english;
        parts = found;
        break;
      }
    }
  }
  const dzongkha = ALL.get(english);
  if (!dzongkha) return text;
  const shown = digits(dzongkha).replace(/\{(\d)\}/g, (_, n) => part(parts[n]));
  // Consent and health texts keep their English below, so that a wrong word cannot mislead anyone.
  return english in DZONGKHA_SAFETY ? `${shown}\n${text}` : shown;
}

/** Gives a text in the chosen language, or in English while it has no translation. */
export const translator = (language: Language): Translate =>
  language === "dz" ? toDzongkha : (text) => text;
