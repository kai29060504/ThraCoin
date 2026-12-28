export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];
export type Stock = Record<BloodGroup, number>;

/** A hospital with fewer usable bags than this in a blood group is shown as low. */
export const LOW_STOCK = 3;

export function emptyStock(): Stock {
  return Object.fromEntries(BLOOD_GROUPS.map((group) => [group, 0])) as Stock;
}

export const URGENCY = {
  now: "Within hours",
  today: "Today",
  week: "This week",
} as const;
export type Urgency = keyof typeof URGENCY;
export const isUrgency = (value: string): value is Urgency => Object.hasOwn(URGENCY, value);

/**
 * Blood groups whose red cells suit a patient, with the patient's own group first.
 * Fixed ABO and Rh rules: a donor may not have an A, B or D antigen the patient lacks.
 * Hospital staff must still cross-match every bag.
 */
export function redCellDonors(patient: BloodGroup): BloodGroup[] {
  const antigens = (group: BloodGroup) => group.replace(/[O-]/g, "").split("");
  return BLOOD_GROUPS.filter((donor) =>
    antigens(donor).every((antigen) => antigens(patient).includes(antigen)),
  ).sort((x, y) => Number(y === patient) - Number(x === patient));
}

/** The alert used when AI is not available. */
export function standardMessage(hospital: string, city: string, urgency: Urgency): string {
  const when = { now: "within hours", today: "today", week: "this week" }[urgency];
  return `${hospital} in ${city} needs blood ${when}, and your blood group may help. If you feel well and can donate, please tap "I can help".`;
}
