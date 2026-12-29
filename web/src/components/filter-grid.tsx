"use client";

import { useState, type ReactNode } from "react";
import { useTranslator } from "@/components/language";
import { PageButtons, usePages } from "@/components/pages";

const SIZE = 9;

export type FilterItem = {
  id: number;
  /** What the search looks through. */
  text: string;
  category: string;
  /** Whether the item stays when the switch is on. */
  match: boolean;
  card: ReactNode;
};

/** Cards that can be searched and filtered by type. */
export function FilterGrid({ items, switchLabel }: { items: FilterItem[]; switchLabel: string }) {
  const t = useTranslator();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [only, setOnly] = useState(false);
  const categories = ["All", ...new Set(items.map((item) => item.category))];
  const words = search.toLowerCase().split(/\s+/);
  const shown = items.filter(
    (item) =>
      (category === "All" || item.category === category) &&
      (!only || item.match) &&
      words.every((word) => item.text.toLowerCase().includes(word)),
  );

  const { top, first, reset, buttons } = usePages(shown.length, SIZE);
  const visible = new Set(shown.slice(first, first + SIZE));

  return (
    <div ref={top} className="scroll-mt-36">
      <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            reset();
          }}
          placeholder={t("Search items")}
          aria-label={t("Search items")}
          className="w-full rounded-xl border border-stone-300 px-4 py-2.5 text-[1rem] sm:w-60 sm:text-sm"
        />
        <div className="flex flex-wrap gap-2">
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === category}
              onClick={() => {
                setCategory(name);
                reset();
              }}
              className="rounded-full bg-stone-100 px-4 py-2 font-medium transition hover:bg-stone-200 aria-pressed:bg-blood-950 aria-pressed:text-white"
            >
              {t(name)}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 font-medium sm:ml-auto">
          <input
            type="checkbox"
            checked={only}
            onChange={(event) => {
              setOnly(event.target.checked);
              reset();
            }}
            className="size-4 accent-blood-700"
          />
          {t(switchLabel)}
        </label>
      </div>
      {shown.length === 0 && <p className="py-8 text-center text-stone-600">{t("Nothing matches.")}</p>}
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {/* Hidden rather than removed, so half-filled forms are kept. */}
        {items.map((item) => (
          <li
            key={item.id}
            hidden={!visible.has(item)}
            className="group flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200 transition duration-200 hover:-translate-y-1 hover:shadow-lg [&[hidden]]:hidden"
          >
            {item.card}
          </li>
        ))}
      </ul>
      <PageButtons {...buttons} />
    </div>
  );
}
