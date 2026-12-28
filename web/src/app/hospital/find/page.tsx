import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { closeAlertAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { FindBlood } from "@/components/find-blood";
import { Badge, Empty, Loading, PageTitle, Section, Table } from "@/components/ui";
import { URGENCY } from "@/lib/blood-groups";
import { getDb } from "@/lib/db";
import { ALERT_HOURS, listSentAlerts } from "@/lib/find-blood";
import { requireRole } from "@/lib/viewer";

export const metadata: Metadata = { title: "Find blood | ThraCoin" };

export default function FindBloodPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const { org } = await requireRole("hospital");
  const alerts = await listSentAlerts(await getDb(), org.id);
  return (
    <>
      <Link href="/hospital" className="justify-self-start text-sm font-medium text-blood-700 hover:underline">← Back to {org.name}</Link>
      <PageTitle title="Find blood" />
      <FindBlood />
      <Section title="Your open alerts">
        {alerts.length === 0 ? (
          <Empty>No open alerts.</Empty>
        ) : (
          <Table headings={["Sent", "Patient's group", "Bags", "Needed", "Donors who replied", "Status", ""]}>
            {alerts.map(({ id, sentOn, bloodGroup, bags, urgency, replies, enough }) => (
              <tr key={id}>
                <td>{sentOn}</td>
                <td>{bloodGroup}</td>
                <td>{bags}</td>
                <td>{URGENCY[urgency]}</td>
                <td>{replies}{enough !== null && ` of ${enough}`}</td>
                <td>
                  {enough !== null && replies >= enough ? (
                    <Badge tone="good">Enough donors</Badge>
                  ) : (
                    <Badge tone="wait">Asking donors</Badge>
                  )}
                </td>
                <td>
                  <ActionForm
                    action={closeAlertAction.bind(null, id)}
                    submitLabel="Close"
                    className=""
                    quiet
                  />
                </td>
              </tr>
            ))}
          </Table>
        )}
        <p className="mt-4 text-sm text-stone-600">
          Donors stop seeing an alert when enough of them replied: half as many again as the bags
          you need, because some can’t give when they arrive. If a donor doesn’t come, remove them
          on your main page and the alert asks again. Alerts close by themselves: “{URGENCY.now}” after {ALERT_HOURS.now} hours, “{URGENCY.today}”
          after {ALERT_HOURS.today} hours and “{URGENCY.week}” after {ALERT_HOURS.week / 24} days.
        </p>
      </Section>
    </>
  );
}
