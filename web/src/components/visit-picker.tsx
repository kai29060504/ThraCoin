"use client";

import { useState } from "react";
import { useTranslator } from "@/components/language";
import { Select } from "@/components/ui";
import type { VisitDay } from "@/lib/visits";

/** The times depend on the chosen day. */
export function VisitPicker({ visits }: { visits: VisitDay[] }) {
  const t = useTranslator();
  const [chosen, setChosen] = useState("");
  // A day can fill up while the page is open.
  const day = visits.find((visit) => visit.day === chosen);
  return (
    <>
      <Select label={t("Day")} name="day" required value={day?.day ?? ""} onChange={(event) => setChosen(event.target.value)}>
        {visits.map((visit) => (
          <option key={visit.day} value={visit.day}>
            {new Date(`${visit.day}T00:00Z`).toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "UTC",
            })}
          </option>
        ))}
      </Select>
      <Select key={day?.day} label={t("Time")} name="time" required disabled={!day}>
        {day?.times.map((time) => <option key={time} value={time}>{time}</option>)}
      </Select>
    </>
  );
}
