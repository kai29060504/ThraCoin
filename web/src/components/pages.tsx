"use client";

import { useRouter } from "next/navigation";
import { Children, useRef, useState, useTransition, type ReactNode } from "react";
import { useTranslator } from "@/components/language";
import { pageNumbers } from "@/lib/page-numbers";

const step =
  "rounded-lg px-3 py-2 font-medium transition enabled:hover:bg-stone-100 disabled:text-stone-400";

/** "11–20 of 43" and the buttons to other pages. Shows nothing if everything fits on one page. */
export function PageButtons({
  page,
  size,
  total,
  onPage,
  busy = false,
}: {
  page: number;
  size: number;
  total: number;
  onPage: (page: number) => void;
  busy?: boolean;
}) {
  const t = useTranslator();
  const last = Math.ceil(total / size);
  if (last <= 1) return null;
  return (
    <nav
      aria-label={t("Pages")}
      aria-busy={busy}
      className={`mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4 text-sm ${busy ? "opacity-60" : ""}`}
    >
      <p role="status" className="text-stone-600 tabular-nums">
        {t(`${(page - 1) * size + 1}–${Math.min(page * size, total)} of ${total}`)}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)} className={step}>
          {t("Previous")}
        </button>
        {pageNumbers(page, last).map((number, i) =>
          number === null ? (
            <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-stone-500">…</span>
          ) : (
            <button
              key={number}
              type="button"
              aria-label={t(`Page ${number}`)}
              aria-current={number === page ? "page" : undefined}
              onClick={() => onPage(number)}
              className="min-w-9 rounded-lg px-2 py-2 font-medium tabular-nums transition hover:bg-stone-100 aria-[current]:bg-blood-950 aria-[current]:text-white"
            >
              {t(String(number))}
            </button>
          ),
        )}
        <button type="button" disabled={page === last} onClick={() => onPage(page + 1)} className={step}>
          {t("Next")}
        </button>
      </div>
    </nav>
  );
}

/** Keeps the open page in range when the list gets shorter, and its top in view. */
export function usePages(total: number, size: number) {
  const [wanted, setWanted] = useState(1);
  const top = useRef<HTMLDivElement>(null);
  const page = Math.min(wanted, Math.max(1, Math.ceil(total / size)));
  return {
    top,
    first: (page - 1) * size,
    reset: () => setWanted(1),
    buttons: {
      page,
      size,
      total,
      onPage: (next: number) => {
        setWanted(next);
        showTop(top.current);
      },
    },
  };
}

/** The menu and the tabs cover the first 140 pixels. */
function showTop(element: HTMLElement | null) {
  if (element && element.getBoundingClientRect().top < 140) element.scrollIntoView();
}

function Rows({ headings, footer, children }: { headings: string[]; footer?: ReactNode; children: ReactNode }) {
  const t = useTranslator();
  // On phones a row is shown as a list. Tables with a total are for comparing, so they scroll instead.
  const labels = Object.fromEntries(headings.map((heading, i) => [`--h${i + 1}`, JSON.stringify(heading && t(heading))]));
  return (
    <div className={`overflow-x-auto ${footer ? "" : "stack"}`} style={labels}>
      <table className="w-full text-left text-sm [&_td]:py-3 [&_td]:pr-4 [&_th]:py-3 [&_th]:pr-4">
        <thead className="text-stone-600">
          <tr>
            {headings.map((heading, i) => (
              <th key={i} scope="col" className="font-medium whitespace-nowrap">
                {heading ? t(heading) : <span className="sr-only">{t("Actions")}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_tr]:border-t [&_tr]:border-stone-200 [&_tr]:transition-colors [&_tr:hover]:bg-stone-50">
          {children}
        </tbody>
        {footer && <tfoot className="border-t-2 border-stone-300">{footer}</tfoot>}
      </table>
    </div>
  );
}

/** A table that shows ten rows at a time. */
export function Table({
  headings,
  footer,
  size = 10,
  children,
}: {
  headings: string[];
  /** A row that stays on every page, such as a total. */
  footer?: ReactNode;
  size?: number;
  children: ReactNode;
}) {
  const rows = Children.toArray(children);
  const { top, first, buttons } = usePages(rows.length, size);
  return (
    <div ref={top} className="scroll-mt-36">
      <Rows headings={headings} footer={footer}>{rows.slice(first, first + size)}</Rows>
      <PageButtons {...buttons} />
    </div>
  );
}

/** Like Table, for a list the server cuts into pages itself. The page is in the address. */
export function ServerTable({
  headings,
  page,
  size,
  total,
  children,
}: {
  headings: string[];
  page: number;
  size: number;
  total: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const top = useRef<HTMLDivElement>(null);
  const [busy, start] = useTransition();
  return (
    <div ref={top} className="scroll-mt-36">
      <Rows headings={headings}>{children}</Rows>
      <PageButtons
        page={page}
        size={size}
        total={total}
        busy={busy}
        onPage={(next) => {
          const query = new URLSearchParams(window.location.search);
          query.set("page", String(next));
          start(() => router.push(`?${query}`, { scroll: false }));
          showTop(top.current);
        }}
      />
    </div>
  );
}

/** A list that shows some of its entries at a time. */
export function PagedList({
  size = 10,
  className,
  children,
}: {
  size?: number;
  className?: string;
  children: ReactNode;
}) {
  const entries = Children.toArray(children);
  const { top, first, buttons } = usePages(entries.length, size);
  return (
    <div ref={top} className="scroll-mt-36">
      <ul className={className}>{entries.slice(first, first + size)}</ul>
      <PageButtons {...buttons} />
    </div>
  );
}
