"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

export type Tab = { id: string; label: string; count?: number; content: ReactNode };

/** The open tab is in the address (?tab=), so links and reloads keep it. */
export function Tabs({ tabs }: { tabs: Tab[] }) {
  const wanted = useSearchParams().get("tab");
  const open = tabs.find((tab) => tab.id === wanted) ?? tabs[0];

  function show(id: string) {
    window.history.replaceState(null, "", `?tab=${id}`);
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <div
        role="tablist"
        className="sticky top-16 z-20 -mx-4 flex gap-1 overflow-x-auto bg-[#f7f4f4]/95 px-4 py-2"
        onKeyDown={(event) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
          if (!step) return;
          const next = tabs[(tabs.indexOf(open) + step + tabs.length) % tabs.length];
          show(next.id);
          document.getElementById(`tab-${next.id}`)?.focus();
        }}
      >
        {tabs.map(({ id, label, count }) => (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={id === open.id}
            aria-controls={`panel-${id}`}
            tabIndex={id === open.id ? 0 : -1}
            onClick={() => show(id)}
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium whitespace-nowrap text-stone-700 transition hover:bg-stone-200 aria-selected:bg-blood-950 aria-selected:text-white"
          >
            {label}
            {!!count && (
              <span className="grid min-w-5 place-items-center rounded-full bg-coin px-1.5 text-xs font-bold text-blood-950">
                {count}
              </span>
            )}
          </button>
        ))}
      </div>
      {tabs.map(({ id, content }) => (
        <div
          key={id}
          id={`panel-${id}`}
          role="tabpanel"
          aria-labelledby={`tab-${id}`}
          hidden={id !== open.id}
          className="grid grid-cols-1 gap-6 [&[hidden]]:hidden"
        >
          {content}
        </div>
      ))}
    </div>
  );
}
