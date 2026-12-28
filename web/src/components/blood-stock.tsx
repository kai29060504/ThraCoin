"use client";

import { useState } from "react";
import { BLOOD_GROUPS, emptyStock, LOW_STOCK, type Stock } from "@/lib/blood-groups";

const FULL = 12;

/**
 * One blood bag per group, filled to show how many are in stock.
 * `hospitals` is how many share this stock: each of them needs enough.
 */
export function BloodBags({ stock, hospitals = 1 }: { stock: Stock; hospitals?: number }) {
  return (
    <dl className="grid grid-cols-4 gap-x-3 gap-y-6 lg:grid-cols-8">
      {BLOOD_GROUPS.map((group) => {
        const bags = stock[group];
        const level = 58 * Math.min(1, bags / (FULL * hospitals));
        const isLow = bags < LOW_STOCK * hospitals;
        return (
          <div key={group} className="grid justify-items-center gap-1 text-center">
            <dt className="sr-only">{group}</dt>
            <svg viewBox="0 0 60 84" className="w-full max-w-20" aria-hidden="true">
              <defs>
                <clipPath id={`bag-${group}`}>
                  <rect x="6" y="14" width="48" height="58" rx="12" />
                </clipPath>
              </defs>
              <path d="M24 14V6h12v8M30 72v11" stroke="#a8a29e" strokeWidth="4" fill="none" strokeLinecap="round" />
              <rect x="6" y="14" width="48" height="58" rx="12" fill="#f5f5f4" />
              <g clipPath={`url(#bag-${group})`}>
                <rect
                  x="0"
                  y="72"
                  width="60"
                  height="58"
                  fill={isLow ? "var(--color-blood-600)" : "var(--color-blood-800)"}
                  style={{ transform: `translateY(${-level}px)`, transition: "transform 0.7s ease-out" }}
                />
                <rect x="12" y="14" width="5" height="58" fill="white" opacity="0.18" />
              </g>
              <rect x="6" y="14" width="48" height="58" rx="12" fill="none" stroke="#a8a29e" strokeWidth="2.500" />
              <rect x="15" y="32" width="30" height="20" rx="5" fill="white" />
              <text x="30" y="46.500" textAnchor="middle" fontSize="12.500" fontWeight="700" fill="#1c1917">{group}</text>
            </svg>
            <dd>
              <span className="text-xl font-semibold tabular-nums">{bags}</span>
              <span className={`block text-xs font-semibold ${isLow ? "text-blood-700" : "text-stone-500"}`}>
                {bags === 0 ? "None" : isLow ? "Low" : "OK"}
              </span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** The ministry's view: all hospitals together, or one of them. */
export function StockExplorer({ hospitals }: { hospitals: { id: number; name: string; stock: Stock }[] }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const hospital = hospitals.find((h) => h.id === chosen);
  const total = emptyStock();
  for (const h of hospitals) for (const group of BLOOD_GROUPS) total[group] += h.stock[group];

  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        {[{ id: null, name: "All hospitals" }, ...hospitals].map(({ id, name }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === (hospital?.id ?? null)}
            onClick={() => setChosen(id)}
            className="rounded-full bg-stone-100 px-4 py-2 font-medium transition hover:bg-stone-200 aria-pressed:bg-blood-950 aria-pressed:text-white"
          >
            {name}
          </button>
        ))}
      </div>
      <BloodBags stock={hospital?.stock ?? total} hospitals={hospital ? 1 : hospitals.length} />
      {!hospital && hospitals.length > 1 && (
        <p className="mt-5 text-sm text-stone-600">
          “Low” here means there is not enough for {LOW_STOCK} bags in every hospital.
        </p>
      )}
    </>
  );
}
