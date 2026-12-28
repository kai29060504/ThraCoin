"use client";

import { useState } from "react";
import { useTranslator } from "@/components/language";
import { BLOOD_GROUPS, redCellDonors, type BloodGroup } from "@/lib/blood-groups";

const givesTo = (donor: BloodGroup) =>
  BLOOD_GROUPS.filter((patient) => redCellDonors(patient).includes(donor));

/** Pick a blood group and see who it can help. */
export function Compatibility() {
  const t = useTranslator();
  const [group, setGroup] = useState<BloodGroup>("O-");
  const helped = givesTo(group);
  return (
    <div className="grid items-center gap-8 lg:grid-cols-2">
      <div>
        <p className="mb-3 font-medium">{t("My blood group is")}</p>
        <div className="grid grid-cols-4 gap-2">
          {BLOOD_GROUPS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === group}
              onClick={() => setGroup(name)}
              className="rounded-2xl bg-white/10 py-4 text-lg font-semibold transition hover:bg-white/20 aria-pressed:scale-105 aria-pressed:bg-coin aria-pressed:text-blood-950"
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite">
        <p className="mb-3 text-2xl font-semibold">
          {t(helped.length === 8 ? "You can help everyone" : `You can help ${helped.length} of 8 blood groups`)}
        </p>
        <ul className="grid grid-cols-4 gap-3">
          {BLOOD_GROUPS.map((patient) => {
            const yes = helped.includes(patient);
            return (
              <li key={patient} className={`transition duration-300 ${yes ? "" : "opacity-35"}`}>
                <svg viewBox="0 0 40 48" className="mx-auto h-20" role="img" aria-label={`${patient}: ${t(yes ? "yes" : "no")}`}>
                  <path
                    d="M20 2S5 20 5 30a15 15 0 0 0 30 0C35 20 20 2 20 2Z"
                    fill={yes ? "var(--color-blood-600)" : "none"}
                    stroke={yes ? "var(--color-blood-600)" : "white"}
                    strokeWidth="2"
                    className="transition-all duration-300"
                  />
                  <text x="20" y="35" textAnchor="middle" fontSize="12" fontWeight="700" fill="white">{patient}</text>
                </svg>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-sm text-blood-200">
          {t("For red cells only. The hospital always tests and matches the blood first.")}
        </p>
      </div>
    </div>
  );
}
