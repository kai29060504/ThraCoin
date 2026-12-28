"use client";

import type { ComponentProps } from "react";
import { control } from "@/components/control";
import { useTranslator } from "@/components/language";

export function Select({
  label,
  children,
  ...props
}: { label: string } & ComponentProps<"select">) {
  const t = useTranslator();
  return (
    <label className="block text-sm font-medium">
      {label}
      <select className={control} defaultValue={props.value === undefined ? "" : undefined} {...props}>
        <option value="" disabled>
          {t("Choose…")}
        </option>
        {children}
      </select>
    </label>
  );
}
