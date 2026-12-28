import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";
import { NumberInput } from "@/components/number-input";
import { TabLink } from "@/components/tabs";
import { BLOOD_GROUPS, type BloodGroup } from "@/lib/blood-groups";

export { PagedList, ServerTable, Table } from "@/components/pages";

const control =
  "mt-1.5 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base transition hover:border-stone-400 sm:text-sm";

const card = "min-w-0 animate-rise rounded-2xl bg-white shadow-sm ring-1 ring-stone-900/5";

/** With `fold`, only the title shows until it is opened. For things that are rarely needed. */
export function Section({
  title,
  detail,
  fold = false,
  children,
}: {
  title: string;
  detail?: ReactNode;
  fold?: boolean;
  children: ReactNode;
}) {
  if (fold) {
    return (
      <details className={`group/fold ${card}`}>
        <summary className="flex list-none items-center gap-4 rounded-2xl p-5 transition hover:bg-stone-50 sm:px-6 [&::-webkit-details-marker]:hidden">
          <div className="grow">
            <h2 className="text-lg font-semibold">{title}</h2>
            {detail && <p className="mt-0.5 text-sm text-stone-600">{detail}</p>}
          </div>
          <Icon name="chevron" className="size-5 shrink-0 text-stone-500 transition group-open/fold:rotate-180" />
        </summary>
        <div className="border-t border-stone-200 p-5 sm:p-6">{children}</div>
      </details>
    );
  }
  return (
    <section className={`p-5 sm:p-6 ${card}`}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {detail && <p className="mt-1 max-w-3xl text-sm text-stone-600">{detail}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** What to show in place of an empty list. */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-stone-300 px-4 py-8 text-center text-sm text-stone-600">
      {children}
    </p>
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
      <select className={control} defaultValue={props.value === undefined ? "" : undefined} {...props}>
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
        <div key={height} className={`${height} animate-pulse rounded-2xl bg-stone-200/70`} />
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

/** An important number. With `tab`, it opens the tab with the details. */
export function Figure({
  label,
  value,
  icon,
  tab,
}: {
  label: string;
  value: ReactNode;
  icon: IconName;
  tab?: string;
}) {
  const content = (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blood-50 text-blood-700">
        <Icon name={icon} className="size-5" />
      </span>
      <span className="flex min-w-0 flex-col-reverse">
        <span className="text-sm text-stone-600">{label}</span>
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
      </span>
    </>
  );
  const box = `flex items-center gap-4 p-4 sm:p-5 ${card}`;
  return tab ? (
    <TabLink tab={tab} className={`transition hover:shadow-md hover:ring-blood-200 ${box}`}>{content}</TabLink>
  ) : (
    <div className={box}>{content}</div>
  );
}

/** Opens a claim's PDF in a new tab. */
export function PdfLink({ id, children }: { id: number | "preview"; children: ReactNode }) {
  return (
    <a
      href={`/claims/${id}`}
      target="_blank"
      rel="noreferrer"
      className="text-sm font-medium whitespace-nowrap text-blood-700 underline"
    >
      {children}
    </a>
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

export function TextArea({ label, ...props }: { label: string } & ComponentProps<"textarea">) {
  return (
    <label className="block text-sm font-medium sm:col-span-full">
      {label}
      <textarea className={control} {...props} />
    </label>
  );
}
