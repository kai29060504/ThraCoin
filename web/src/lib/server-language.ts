import { cookies } from "next/headers";
import { LANGUAGE_COOKIE, translator, type Language } from "./language";

export async function getLanguage(): Promise<Language> {
  return (await cookies()).get(LANGUAGE_COOKIE)?.value === "dz" ? "dz" : "en";
}

export const getTranslator = async () => translator(await getLanguage());
