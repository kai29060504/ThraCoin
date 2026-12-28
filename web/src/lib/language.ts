import { DZONGKHA } from "./dz.ts";

export type Language = "en" | "dz";
export type Translate = (text: string) => string;
export const LANGUAGE_COOKIE = "thra_language";

/** Gives a text in the chosen language, or in English while it has no translation. */
export const translator = (language: Language): Translate =>
  language === "dz" ? (text) => DZONGKHA[text] ?? text : (text) => text;
