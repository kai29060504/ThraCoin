"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { isStaffPage, LANGUAGE_COOKIE, translator, type Language } from "@/lib/language";

const Context = createContext<Language>("en");
export const useTranslator = () => translator(useContext(Context));

export function LanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
  const shown = isStaffPage(usePathname()) ? "en" : language;
  return (
    <Context value={shown}>
      <div lang={shown} className="contents">{children}</div>
    </Context>
  );
}

/** A text in the chosen language, for places that do not know the page. */
export function T({ children }: { children: string }) {
  return useTranslator()(children);
}

const NAMES: Record<Language, string> = { en: "English", dz: "རྫོང་ཁ" };

/** Shows the other language. The choice is kept for a year. */
export function LanguageSwitch() {
  const router = useRouter();
  const other = useContext(Context) === "en" ? "dz" : "en";
  return (
    <button
      type="button"
      lang={other}
      className="rounded-lg px-2 py-1 font-medium whitespace-nowrap text-stone-700 transition hover:bg-stone-100"
      onClick={() => {
        document.cookie = `${LANGUAGE_COOKIE}=${other}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
    >
      {NAMES[other]}
    </button>
  );
}
