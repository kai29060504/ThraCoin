"use client";

import { useState } from "react";

type Point = { month: string; value: number };

const [HEIGHT, LEFT, BOTTOM, TOP] = [220, 36, 28, 22];
const PLOT = HEIGHT - BOTTOM - TOP;
const NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const name = (month: string) => NAMES[Number(month.slice(5)) - 1];
const full = (month: string) => `${name(month)} ${month.slice(0, 4)}`;

/** A round step, so that the axis has whole numbers and at most 5 lines. */
function axisStep(max: number): number {
  for (let size = 1; ; size *= 10) {
    for (const step of [1, 2, 5]) if (step * size * 4 >= max) return step * size;
  }
}

/** One bar for each month. Point at a month, or move to it with Tab, to see its number. */
export function MonthChart({ months, unit }: { months: Point[]; unit: string }) {
  if (months.every(({ value }) => value === 0)) {
    return <p className="text-sm text-stone-600">Nothing recorded in these 12 months yet.</p>;
  }
  return (
    <div>
      {/* Two sizes, so that the text is readable on phones too. */}
      <div className="sm:hidden"><Plot width={330} bar={14} months={months} unit={unit} /></div>
      <div className="hidden max-w-3xl sm:block"><Plot width={768} bar={24} months={months} unit={unit} /></div>
      <details className="mt-3 text-sm">
        <summary className="font-medium text-blood-700">Show as a table</summary>
        <table className="mt-3 w-full max-w-sm text-left [&_td]:py-1.5 [&_th]:py-1.5">
          <thead className="text-stone-600">
            <tr>
              <th scope="col" className="font-medium">Month</th>
              <th scope="col" className="text-right font-medium">{unit[0].toUpperCase() + unit.slice(1)}</th>
            </tr>
          </thead>
          <tbody className="[&_tr]:border-t [&_tr]:border-stone-200">
            {months.map(({ month, value }) => (
              <tr key={month}>
                <td>{full(month)}</td>
                <td className="text-right tabular-nums">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function Plot({ width, bar, months, unit }: { width: number; bar: number; months: Point[]; unit: string }) {
  const [active, setActive] = useState<number>();
  const max = Math.max(...months.map(({ value }) => value));
  const step = axisStep(max);
  const top = Math.ceil(max / step) * step;
  const y = (value: number) => TOP + PLOT * (1 - value / top);
  const slot = (width - LEFT) / months.length;
  // The highest month and the latest one have their number written on them.
  const labelled = new Set([months.findIndex(({ value }) => value === max), months.length - 1]);
  const shown = active === undefined ? undefined : months[active];

  return (
      <div className="relative">
        <svg viewBox={`0 0 ${width} ${HEIGHT}`} className="w-full" role="group" aria-label={`${unit} per month`}>
          {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((value) => (
            <g key={value}>
              <line x1={LEFT} x2={width} y1={y(value)} y2={y(value)} stroke={value === 0 ? "#a8a29e" : "#e7e5e4"} />
              <text x={LEFT - 8} y={y(value) + 4} textAnchor="end" className="fill-stone-600 text-xs tabular-nums">
                {value}
              </text>
            </g>
          ))}
          {months.map(({ month, value }, i) => {
            const x = LEFT + i * slot + slot / 2 - bar / 2;
            const height = y(0) - y(value);
            const round = Math.min(4, height);
            return (
              <g
                key={month}
                tabIndex={0}
                role="img"
                aria-label={`${full(month)}: ${value} ${unit}`}
                className="outline-none"
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(undefined)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(undefined)}
              >
                <rect x={LEFT + i * slot} y={TOP} width={slot} height={PLOT + BOTTOM} fill={active === i ? "#f5f5f4" : "transparent"} />
                {value > 0 && (
                  <path
                    d={`M${x} ${y(0)}v${round - height}q0-${round} ${round}-${round}h${bar - 2 * round}q${round} 0 ${round} ${round}V${y(0)}Z`}
                    fill={active === i ? "var(--color-blood-800)" : "var(--color-blood-600)"}
                  />
                )}
                {labelled.has(i) && active !== i && value > 0 && (
                  <text x={x + bar / 2} y={y(value) - 6} textAnchor="middle" className="fill-stone-900 text-xs font-semibold">
                    {value}
                  </text>
                )}
                <text x={x + bar / 2} y={HEIGHT - 9} textAnchor="middle" className="fill-stone-600 text-[11px]">
                  {name(month)}
                </text>
              </g>
            );
          })}
        </svg>
        {shown && active !== undefined && (
          <p
            aria-hidden="true"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-stone-900 px-3 py-1.5 text-xs whitespace-nowrap text-white shadow-lg"
            style={{
              left: `${Math.min(80, Math.max(20, (100 * (LEFT + active * slot + slot / 2)) / width))}%`,
              top: `${(100 * (y(shown.value) - 6)) / HEIGHT}%`,
            }}
          >
            <strong>{shown.value}</strong> {unit}, {full(shown.month)}
          </p>
        )}
      </div>
  );
}
