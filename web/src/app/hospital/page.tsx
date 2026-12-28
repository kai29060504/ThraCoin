import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { markBagUsedAction, recordDonationAction, sendRewardAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { ActivityList } from "@/components/activity";
import { BloodBags } from "@/components/blood-stock";
import { AutoRefresh, Counter } from "@/components/live";
import { Tabs } from "@/components/tabs";
import {
  Badge,
  BloodGroupField,
  buttonStyle,
  Field,
  Figure,
  Loading,
  PageTitle,
  Section,
  Select,
  Table,
} from "@/components/ui";
import { listActivity } from "@/lib/activity";
import { listBags, MAX_SHELF_DAYS } from "@/lib/blood-bank";
import { emptyStock } from "@/lib/blood-groups";
import { coinBalance, donationReward, isRewarded } from "@/lib/chain";
import { getDb } from "@/lib/db";
import { listOffers } from "@/lib/donors";
import { requireRole } from "@/lib/viewer";

export const metadata: Metadata = { title: "Hospital | ThraCoin" };

const SHOWN = 50;
const STATUS = {
  available: { tone: "good", label: "Available" },
  used: { tone: "plain", label: "Used" },
  expired: { tone: "bad", label: "Expired" },
} as const;
const DAY_MS = 24 * 60 * 60 * 1000;

export default function HospitalPage({ searchParams }: PageProps<"/hospital">) {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/hospital">, "searchParams">) {
  const { donor: chosenId } = await searchParams;
  const { org, wallet } = await requireRole("hospital");
  const db = await getDb();
  const [bags, offers, balance, reward, activity] = await Promise.all([
    listBags(db, org.id),
    listOffers(db, org.id),
    coinBalance(wallet),
    donationReward(),
    listActivity(db, wallet),
  ]);
  const shown = bags.slice(0, SHOWN);
  const rewarded = await Promise.all(
    shown.map(({ chainId }) => (chainId ? isRewarded(chainId) : false)),
  );
  const available = bags
    .filter((bag) => bag.status === "available")
    .sort((x, y) => x.expiresOn.localeCompare(y.expiresOn));
  const stock = emptyStock();
  for (const bag of available) stock[bag.bloodGroup]++;

  const chosen = offers.find((donor) => String(donor.id) === chosenId);
  const now = new Date().getTime();
  const dateIn = (days: number) => new Date(now + days * DAY_MS).toISOString().slice(0, 10);

  return (
    <>
      <AutoRefresh />
      <PageTitle title={org.name} detail={org.city}>
        <Link href="/hospital/find" className={buttonStyle}>Find blood</Link>
      </PageTitle>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Figure label="Coins to give donors" value={<Counter value={balance} unit=" THRA" />} />
        <Figure label="Usable bags" value={<Counter value={available.length} />} />
        <Figure label="Donors waiting for you" value={<Counter value={offers.length} />} />
      </dl>
      <Tabs
        tabs={[
          {
            id: "stock",
            label: "Blood stock",
            content: (
              <>
                <Section title="Usable bags in stock">
                  <BloodBags stock={stock} />
                </Section>
        <Section title="Use a bag">
          {available.length === 0 ? (
            <p>No usable bags in stock.</p>
          ) : (
            <ActionForm action={markBagUsedAction} submitLabel="Mark as used">
              <Select label="Bag (soonest expiry first)" name="bagId" required>
                {available.map((bag) => (
                  <option key={bag.id} value={bag.id}>
                    {bag.bloodGroup} · {bag.bagNumber} · expires {bag.expiresOn}
                  </option>
                ))}
              </Select>
              <Field label="Hospital patient ID" name="patientId" required maxLength={50} />
            </ActionForm>
          )}
          <p className="mt-4 text-sm text-stone-600">
            This does not check that the blood suits the patient. Staff must confirm that first.
            The donor never sees the patient ID.
          </p>
        </Section>
              </>
            ),
          },
          {
            id: "donors",
            label: "Donors",
            count: offers.length,
            content: (
              <>
      <Section title="Donors who offered to donate here">
        {offers.length === 0 ? (
          <p>No offers right now.</p>
        ) : (
          <Table headings={["Name", "Group (not confirmed)", "City", "Phone", "Answered an alert", ""]}>
            {offers.map((donor) => (
              <tr key={donor.id}>
                <td>{donor.name}</td>
                <td>{donor.bloodGroup}</td>
                <td>{donor.city}</td>
                <td>{donor.phone}</td>
                <td>{donor.answeredAlert ? <Badge tone="good">Yes</Badge> : "–"}</td>
                <td>
                  <Link href={`/hospital?tab=donors&donor=${donor.id}#record`} className="font-medium text-blood-700 underline">
                    Record donation
                  </Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
        <div id="record">
                <Section title="Record a donation">
          <ActionForm action={recordDonationAction} submitLabel="Record and send reward">
            {/* The key refills the fields when another donor is chosen. */}
            <div key={chosen?.id ?? "new"} className="contents">
              <Field label="Donor name" name="donorName" required maxLength={100} defaultValue={chosen?.name} />
              <Field label="Donor wallet address" name="wallet" required placeholder="0x…" defaultValue={chosen?.wallet} />
              <Select label="Sex" name="sex" required defaultValue={chosen?.sex ?? ""}>
                <option value="male">Male (waits 90 days)</option>
                <option value="female">Female (waits 120 days)</option>
              </Select>
              {/* Never prefilled: staff must enter the tested blood group. */}
              <BloodGroupField label="Tested blood group" />
              <Field label="Bag number" name="bagNumber" required maxLength={50} />
              <Field
                label="Expiry date"
                name="expiresOn"
                type="date"
                required
                defaultValue={dateIn(35)}
                min={dateIn(1)}
                max={dateIn(MAX_SHELF_DAYS)}
              />
            </div>
          </ActionForm>
          <p className="mt-4 text-sm text-stone-600">
            The donor receives {reward} THRA. Only wallet addresses and a random ID go on the
            blockchain.
          </p>
        </Section>
                </div>
              </>
            ),
          },
          {
            id: "records",
            label: "Records",
            content: (
      <Section title="Donation records">
        {bags.length > SHOWN && (
          <p className="mb-3 text-sm text-stone-600">
            Showing the latest {SHOWN} of {bags.length}.
          </p>
        )}
        <Table headings={["Bag", "Group", "Donor", "Donated", "Expires", "Status", "Patient ID", "Reward"]}>
          {shown.map((bag, i) => (
            <tr key={bag.id}>
              <td>{bag.bagNumber}</td>
              <td>{bag.bloodGroup}</td>
              <td>{bag.donorName}</td>
              <td className="whitespace-nowrap">{bag.donatedOn}</td>
              <td className="whitespace-nowrap">{bag.expiresOn}</td>
              <td><Badge tone={STATUS[bag.status].tone}>{STATUS[bag.status].label}</Badge></td>
              <td>{bag.patientId ?? "–"}</td>
              <td>
                {!bag.chainId ? (
                  "–"
                ) : rewarded[i] ? (
                  <Badge tone="good">Sent</Badge>
                ) : (
                  <ActionForm
                    action={sendRewardAction.bind(null, bag.id)}
                    submitLabel="Send reward"
                    className=""
                    quiet
                  />
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Section>
            ),
          },
          { id: "activity", label: "Blockchain", content: <ActivityList activity={activity} /> },
        ]}
      />
    </>
  );
}
