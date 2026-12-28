export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];
export type Stock = Record<BloodGroup, number>;

/** A hospital with fewer usable bags than this in a blood group is shown as low. */
export const LOW_STOCK = 3;

/** What staff must confirm before each donation. The limits are the country's own. */
export const HEALTH_CHECK = {
  checkedAge: "I checked an ID card: this is the donor, and their age is allowed.",
  checkedBody:
    "Weight, haemoglobin, blood pressure, pulse and temperature are within national limits.",
  checkedHistory:
    "I asked about illness, medicines, travel, pregnancy and infection risks, and found no reason to wait.",
  checkedConsent: "The donor agreed to donate and to have their blood tested.",
} as const;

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

/** The ministry's alert. Only donors with the group that is short see it. */
export const MINISTRY_MESSAGE =
  'Hospitals are running low on your blood group. If you feel well and can donate, please choose a hospital and tap "I can help".';

/** The alert used when AI is not available. */
export function standardMessage(hospital: string, city: string, urgency: Urgency): string {
  const when = { now: "within hours", today: "today", week: "this week" }[urgency];
  return `${hospital} in ${city} needs blood ${when}, and your blood group may help. If you feel well and can donate, please tap "I can help".`;
}
