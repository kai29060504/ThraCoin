import Link from "next/link";
import { Icon } from "@/components/icons";
import { TabLink } from "@/components/tabs";

export type Task = {
  /** Nothing is shown for 0. */
  count: number;
  text: string;
  /** The tab or page where it is done. */
  tab?: string;
  href?: string;
  urgent?: boolean;
};

const row =
  "group flex w-full items-center gap-4 rounded-xl px-3 py-3 text-left text-sm transition hover:bg-stone-50";

/** What this person should do next, with a shortcut to each. */
export function Todo({ tasks }: { tasks: Task[] }) {
  const open = tasks.filter(({ count }) => count > 0);
  if (open.length === 0) {
    return (
      <p className="flex items-center gap-3 rounded-2xl bg-emerald-50 px-5 py-4 text-sm font-medium text-emerald-900">
        <Icon name="check" className="size-5 shrink-0" />
        Nothing needs your attention right now.
      </p>
    );
  }
  return (
    <section className="animate-rise rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-900/5 sm:p-4">
      <h2 className="px-3 pt-2 pb-1 text-lg font-semibold">Needs your attention</h2>
      <ul>
        {open.map(({ count, text, tab, href, urgent }) => {
          const content = (
            <>
              <span
                className={`grid h-8 min-w-8 shrink-0 place-items-center rounded-full px-2 text-sm font-bold tabular-nums ${urgent ? "bg-blood-700 text-white" : "bg-coin text-blood-950"}`}
              >
                {count}
              </span>
              <span className="grow font-medium">{text}</span>
              <Icon name="arrow" className="size-4 shrink-0 text-stone-400 transition group-hover:translate-x-0.5 group-hover:text-blood-700" />
            </>
          );
          return (
            <li key={text}>
              {href ? (
                <Link href={href} className={row}>{content}</Link>
              ) : (
                <TabLink tab={tab!} className={row}>{content}</TabLink>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
