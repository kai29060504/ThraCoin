export type Sex = "male" | "female";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Minimum days between donations.
 *
 * The contract enforces 90 days for everyone. The longer wait for women is
 * enforced only here, because putting it on-chain would make a donor's sex public.
 */
export const WAIT_DAYS: Record<Sex, number> = { male: 90, female: 120 };

/** When the donor may give again, or null if they have never donated. */
export function nextDonationDate(sex: Sex, lastDonation: Date | null): Date | null {
  if (!lastDonation) return null;
  return new Date(lastDonation.getTime() + WAIT_DAYS[sex] * DAY_MS);
}

/** Checks the waiting period only. Hospital staff still decide medical fitness. */
export function hasWaitedLongEnough(
  sex: Sex,
  lastDonation: Date | null,
  now: Date = new Date(),
): boolean {
  const next = nextDonationDate(sex, lastDonation);
  return next === null || now >= next;
}
