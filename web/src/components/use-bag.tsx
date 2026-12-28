"use client";

import { useState } from "react";
import { markBagUsedAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Field, Select } from "@/components/ui";
import { BLOOD_GROUPS, redCellDonors, type BloodGroup } from "@/lib/blood-groups";

type Bag = { id: number; bloodGroup: BloodGroup; bagNumber: string; expiresOn: string };

/** Lists only bags that suit the patient. The server checks this again. */
export function UseBag({ bags }: { bags: Bag[] }) {
  const [patient, setPatient] = useState<BloodGroup>();
  const suitable = patient
    ? bags.filter((bag) => redCellDonors(patient).includes(bag.bloodGroup))
    : [];
  return (
    <div onReset={() => setPatient(undefined)}>
      <ActionForm action={markBagUsedAction} submitLabel="Mark as used">
        <Select
          label="Patient’s blood group"
          name="patientGroup"
          required
          onChange={(event) => setPatient(event.target.value as BloodGroup)}
        >
          {BLOOD_GROUPS.map((group) => <option key={group}>{group}</option>)}
        </Select>
        <Field label="Hospital patient ID" name="patientId" required maxLength={50} />
        {/* The key clears the chosen bag when the patient changes. */}
        <Select
          key={patient}
          label="Suitable bag (soonest expiry first)"
          name="bagId"
          required
          disabled={suitable.length === 0}
        >
          {suitable.map((bag) => (
            <option key={bag.id} value={bag.id}>
              {bag.bloodGroup} · {bag.bagNumber} · expires {bag.expiresOn}
            </option>
          ))}
        </Select>
        {patient && suitable.length === 0 && (
          <p className="self-end text-sm font-medium text-blood-700">
            No usable bag here suits a patient with {patient}. Try “Find blood”.
          </p>
        )}
        <label className="flex items-start gap-2 text-sm sm:col-span-full">
          <input type="checkbox" name="crossMatched" required className="mt-0.5 size-4 shrink-0 accent-blood-700" />
          The lab cross-matched this bag with this patient’s blood, and it is compatible.
        </label>
      </ActionForm>
    </div>
  );
}
