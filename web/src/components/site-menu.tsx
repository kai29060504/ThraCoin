"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslator } from "@/components/language";
import { useEffect, useRef, type ReactNode } from "react";

const LINKS = [
  ["/#how", "How it works"],
  ["/#roles", "Who it’s for"],
  ["/#faq", "Questions"],
  ["/contact", "Contact us"],
] as const;

const STAFF_PAGES = ["/ministry", "/hospital", "/store"];

/** Hides its content on the pages where people work after connecting their wallet. `donor` keeps it on the donor's page. */
export function PublicOnly({ donor = false, children }: { donor?: boolean; children: ReactNode }) {
  const path = usePathname();
  const hidden = donor ? STAFF_PAGES : [...STAFF_PAGES, "/donor"];
  return hidden.some((page) => path === page || path.startsWith(`${page}/`)) ? null : children;
}

/** The links to public pages: a row on large screens, a menu on small ones. */
export function SiteMenu() {
  const path = usePathname();
  const t = useTranslator();
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => menu.current?.removeAttribute("open");
  useEffect(() => {
    const outside = (event: Event) => {
      if (!menu.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && close();
    document.addEventListener("click", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("click", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  const links = LINKS.map(([href, label]) => (
    <Link
      key={href}
      href={href}
      onClick={close}
      aria-current={path === href ? "page" : undefined}
      className="rounded-lg px-3 py-2 font-medium text-stone-700 transition hover:bg-stone-100 hover:text-stone-900 aria-[current]:text-blood-700"
    >
      {t(label)}
    </Link>
  ));
  return (
    <>
      <div className="hidden items-center lg:flex">{links}</div>
      <details ref={menu} className="relative order-last lg:hidden">
        <summary
          aria-label={t("Menu")}
          className="grid size-10 list-none place-items-center rounded-lg hover:bg-stone-100 [&::-webkit-details-marker]:hidden"
        >
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </summary>
        <div className="absolute right-0 mt-2 grid w-56 animate-pop rounded-2xl bg-white p-2 shadow-xl ring-1 ring-stone-900/10">
          {links}
        </div>
      </details>
    </>
  );
}
