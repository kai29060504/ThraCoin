import { T } from "@/components/language";
import { Empty, PagedList, Section } from "@/components/ui";
import type { Activity } from "@/lib/activity";
import { explorerLink, NETWORK_NAME, shortAddress } from "@/lib/thracoin";

export function ActivityList({ activity }: { activity: Activity[] }) {
  return (
    <Section
      title={<T>Your blockchain activity</T>}
      detail={<T>{`Everything you confirmed here is saved on ${NETWORK_NAME}. The app sends it for you, so it does not appear in MetaMask’s own activity list.`}</T>}
    >
      {activity.length === 0 ? (
        <Empty><T>Nothing yet.</T></Empty>
      ) : (
        <PagedList className="grid gap-1">
          {activity.map(({ hash, title, detail, at }) => {
            const link = explorerLink(hash);
            return (
              <li key={hash} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-3 py-3 text-sm hover:bg-stone-50">
                <span aria-hidden="true" className="size-2.5 rounded-full bg-emerald-500" />
                <span className="min-w-40 grow">
                  <strong className="block font-medium"><T>{title}</T></strong>
                  <span className="text-stone-600"><T>{detail}</T></span>
                </span>
                <span className="text-stone-600 tabular-nums"><T>{`${at} UTC`}</T></span>
                {link ? (
                  <a href={link} target="_blank" rel="noreferrer" className="font-medium text-blood-700 underline">
                    {shortAddress(hash)}
                  </a>
                ) : (
                  <code title={hash}>{shortAddress(hash)}</code>
                )}
              </li>
            );
          })}
        </PagedList>
      )}
    </Section>
  );
}
