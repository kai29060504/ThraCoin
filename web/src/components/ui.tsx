import type { ComponentProps, ReactNode } from "react";
import { NumberInput } from "@/components/number-input";
import { BLOOD_GROUPS, type BloodGroup } from "@/lib/blood-groups";

const control =
  "mt-1.5 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base transition hover:border-stone-400 sm:text-sm";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 animate-rise rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-900/5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function Field({ label, ...props }: { label: string } & ComponentProps<"input">) {
  const Input = props.type === "number" ? NumberInput : "input";
  return (
    <label className="block text-sm font-medium">
      {label}
      <Input className={control} autoComplete="off" {...props} />
    </label>
  );
}

export function Select({
  label,
  children,
  ...props
}: { label: string } & ComponentProps<"select">) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <select className={control} defaultValue="" {...props}>
        <option value="" disabled>
          Choose…
        </option>
        {children}
      </select>
    </label>
  );
}

/** The eight blood groups as buttons. */
export function BloodGroupField({
  label,
  defaultValue,
}: {
  label: string;
  defaultValue?: BloodGroup;
}) {
  return (
    <fieldset className="sm:col-span-full">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-1.5 grid grid-cols-4 gap-2 sm:grid-cols-8">
        {BLOOD_GROUPS.map((group) => (
          <label
            key={group}
            className="relative grid cursor-pointer place-items-center rounded-xl border border-stone-300 bg-white py-2.5 font-semibold transition hover:border-blood-600 has-checked:border-blood-700 has-checked:bg-blood-700 has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-coin"
          >
            <input
              type="radio"
              name="bloodGroup"
              value={group}
              defaultChecked={group === defaultValue}
              required
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {group}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Loading() {
  return (
    <div className="grid gap-6">
      <p className="sr-only">Loading…</p>
      {["h-24", "h-40", "h-64"].map((height) => (
        <div key={height} className={`${height} animate-pulse rounded-3xl bg-stone-200/70`} />
      ))}
    </div>
  );
}

export const buttonStyle =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-blood-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blood-800 active:scale-[0.98] disabled:opacity-60";

export function PageTitle({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
        {detail && <p className="mt-1 text-stone-600">{detail}</p>}
      </div>
      {children}
    </div>
  );
}

export function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="animate-rise rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-900/5">
      <dt className="text-sm text-stone-600">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

const BADGES = {
  good: "bg-emerald-100 text-emerald-900",
  bad: "bg-blood-100 text-blood-800",
  wait: "bg-amber-100 text-amber-900",
  plain: "bg-stone-200 text-stone-800",
};
export function Badge({ tone, children }: { tone: keyof typeof BADGES; children: ReactNode }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${BADGES[tone]}`}>
      {children}
    </span>
  );
}

export function Table({ headings, children }: { headings: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm [&_td]:py-3 [&_td]:pr-4 [&_th]:py-3 [&_th]:pr-4">
        <thead className="text-stone-600">
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col" className="font-medium whitespace-nowrap">{heading}</th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_tr]:border-t [&_tr]:border-stone-200 [&_tr]:transition-colors [&_tr:hover]:bg-stone-50">
          {children}
        </tbody>
      </table>
    </div>
  );
}

export function TextArea({ label, ...props }: { label: string } & ComponentProps<"textarea">) {
  return (
    <label className="block text-sm font-medium sm:col-span-full">
      {label}
      <textarea className={control} {...props} />
    </label>
  );
}
