import type { HospitalStock } from "./blood-bank.ts";
import { BLOOD_GROUPS, LOW_STOCK, type BloodGroup } from "./blood-groups.ts";

/** How far ahead to look for bags that will expire. */
export const SOON_DAYS = 7;

/** Most serious first. */
export const LEVELS = ["none", "short", "uneven", "soon"] as const;
export type Level = (typeof LEVELS)[number];

export type Move = { from: string; to: string; bags: number };
export type Shortage = {
  group: BloodGroup;
  level: Level;
  /** Hospitals that are low now or, for "soon", will be. */
  low: { name: string; bags: number }[];
  /** Bags that could move without making the giving hospital low. */
  moves: Move[];
  /** Bags still missing after those moves. */
  missing: number;
  expiring: number;
};

const sum = (numbers: number[]) => numbers.reduce((total, n) => total + n, 0);

function planMoves(hospitals: HospitalStock[], group: BloodGroup) {
  const spare = new Map(hospitals.map((h) => [h.id, Math.max(0, h.stock[group] - LOW_STOCK)]));
  const moves: Move[] = [];
  let missing = 0;
  // The emptiest hospital first.
  const low = hospitals
    .filter((h) => h.stock[group] < LOW_STOCK)
    .sort((x, y) => x.stock[group] - y.stock[group]);
  const near = (x: HospitalStock, y: HospitalStock) =>
    Number(x.city.toLowerCase() === y.city.toLowerCase());
  for (const to of low) {
    let need = LOW_STOCK - to.stock[group];
    const givers = hospitals
      .filter((h) => spare.get(h.id)! > 0)
      .sort((x, y) => near(y, to) - near(x, to) || spare.get(y.id)! - spare.get(x.id)!);
    for (const from of givers) {
      const bags = Math.min(need, spare.get(from.id)!);
      if (bags === 0) break;
      moves.push({ from: from.name, to: to.name, bags });
      spare.set(from.id, spare.get(from.id)! - bags);
      need -= bags;
    }
    missing += need;
  }
  return { low, moves, missing };
}

/**
 * One warning per blood group that is, or will soon be, low in at least one hospital.
 * `later` is the part of the same stock that will not have expired in SOON_DAYS days.
 */
export function findShortages(now: HospitalStock[], later: HospitalStock[]): Shortage[] {
  const shortages: Shortage[] = [];
  for (const group of BLOOD_GROUPS) {
    const total = (hospitals: HospitalStock[]) => sum(hospitals.map((h) => h.stock[group]));
    const plan = planMoves(now, group);
    const soon = later.filter((h) => h.stock[group] < LOW_STOCK);
    if (plan.low.length === 0 && soon.length === 0) continue;

    const level: Level =
      total(now) === 0 && now.length > 0
        ? "none"
        : plan.missing > 0
          ? "short"
          : plan.low.length > 0
            ? "uneven"
            : "soon";
    shortages.push({
      group,
      level,
      low: (level === "soon" ? soon : plan.low).map((h) => ({
        name: h.name,
        bags: h.stock[group],
      })),
      moves: plan.moves,
      missing: plan.missing,
      expiring: total(now) - total(later),
    });
  }
  return shortages.sort((x, y) => LEVELS.indexOf(x.level) - LEVELS.indexOf(y.level));
}
