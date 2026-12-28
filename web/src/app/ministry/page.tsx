import { formatEther, parseEther } from "ethers";
import type { Metadata } from "next";
import { Suspense } from "react";
import {
  addOrganizationAction,
  alertShortageAction,
  closeShortageAlertAction,
  markClaimPaidAction,
  mintAction,
  moveDonorAction,
  refuseClaimAction,
  registerOrganizationAction,
  removeOrganizationAction,
} from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { ActivityList } from "@/components/activity";
import { StockExplorer } from "@/components/blood-stock";
import { MonthChart } from "@/components/month-chart";
import { AutoRefresh, Counter } from "@/components/live";
import { Tabs } from "@/components/tabs";
import { Todo } from "@/components/todo";
import {
  Badge,
  Empty,
  Field,
  Figure,
  Loading,
  PagedList,
  PageTitle,
  PdfLink,
  Section,
  Select,
  Table,
} from "@/components/ui";
import { listActivity } from "@/lib/activity";
import { listHospitalStock, type HospitalStock } from "@/lib/blood-bank";
import { BLOOD_GROUPS, LOW_STOCK, type BloodGroup, type Stock } from "@/lib/blood-groups";
import { chainRole, coinBalance, hasRefunds } from "@/lib/chain";
import { syncClaims } from "@/lib/chain-claims";
import { countClaimedSales, refusalReasons } from "@/lib/claims";
import { latestMessages } from "@/lib/contact";
import { getDb } from "@/lib/db";
import { countReadyDonors, listSentAlerts, type SentAlert } from "@/lib/find-blood";
import { listOrganizations, organizationNames, type Organization } from "@/lib/organizations";
import { feeWalletStatus } from "@/lib/relayer";
import { findShortages, SOON_DAYS, type Level, type Shortage } from "@/lib/shortages";
import { NETWORK_NAME, shortAddress } from "@/lib/thracoin";
import { monthlyTotals } from "@/lib/trends";
import { requireRole } from "@/lib/viewer";

export const metadata: Metadata = { title: "Ministry | ThraCoin" };

export default function MinistryPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard />
    </Suspense>
  );
}

const LOW_FEES = parseEther("0.01");

type OnChain<T> = T & { registered: boolean; balance: number };

function withChain<T extends Organization>(orgs: T[]): Promise<OnChain<T>[]> {
  return Promise.all(
    orgs.map(async (org) => {
      const [role, balance] = await Promise.all([chainRole(org.wallet), coinBalance(org.wallet)]);
      return { ...org, registered: role === org.kind, balance };
    }),
  );
}

async function Dashboard() {
  const { wallet } = await requireRole("admin");
  const db = await getDb();
  const [hospitals, stores, claims, names, messages, laterStock, readyDonors, alerts, fees, activity, months, reasons, canRefuse] =
    await Promise.all([
    listHospitalStock(db).then(withChain),
    listOrganizations(db, "store").then(withChain),
    syncClaims(db),
    organizationNames(db),
    latestMessages(db),
    listHospitalStock(db, SOON_DAYS),
    countReadyDonors(db),
    listSentAlerts(db, null),
    feeWalletStatus(),
    listActivity(db, wallet),
    monthlyTotals(db),
    refusalReasons(db),
    hasRefunds(),
  ]);

  const shortages = findShortages(hospitals, laterStock);
  const bags = hospitals.reduce(
    (sum, { stock }) => sum + BLOOD_GROUPS.reduce((n, group) => n + stock[group], 0),
    0,
  );
  const claimedSales = await countClaimedSales(db);
  const unpaid = claims.filter((claim) => !claim.paid && !claim.refused);
  const short = shortages.filter(({ level }) => level === "none" || level === "short").length;
  const unregistered = [...hospitals, ...stores].filter((org) => !org.registered).length;
  const withoutCoins = hospitals.filter((org) => org.registered && org.balance === 0).length;

  return (
    <>
      <AutoRefresh seconds={20} />
      <PageTitle title="Ministry dashboard" detail="Blood stock, hospitals, stores and coins" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Figure icon="bag" tab="blood" label="Usable bags" value={<Counter value={bags} />} />
        <Figure icon="drop" tab="blood" label="Blood groups to watch" value={<Counter value={shortages.length} />} />
        <Figure icon="building" tab="places" label="Hospitals and stores" value={<Counter value={hospitals.length + stores.length} />} />
        <Figure
          icon="coin"
          tab="coins"
          label="Owed to stores"
          value={<Counter value={unpaid.reduce((sum, claim) => sum + claim.amount, 0)} unit=" THRA" />}
        />
      </div>
      {fees && fees.balance < LOW_FEES && (
        <p className="rounded-2xl bg-amber-100 p-4 text-amber-950">
          The fee wallet is almost empty. Send test ETH on {NETWORK_NAME} to{" "}
          <strong className="break-all">{fees.address}</strong>, or nobody can confirm actions.
        </p>
      )}
      {!fees && (
        <p className="rounded-2xl bg-amber-100 p-4 text-amber-950">
          The fee wallet is not set up, so actions cannot be sent to {NETWORK_NAME} yet. Run{" "}
          <code>npm run setup:sepolia</code> in the web folder.
        </p>
      )}

      <Todo
        tasks={[
          { count: short, text: `blood ${short === 1 ? "group is" : "groups are"} short`, tab: "blood", urgent: true },
          { count: unpaid.length, text: `store ${unpaid.length === 1 ? "claim" : "claims"} to check and pay`, tab: "coins" },
          { count: unregistered, text: `${unregistered === 1 ? "hospital or store is" : "hospitals or stores are"} not registered on the blockchain yet`, tab: "places" },
          { count: withoutCoins, text: `${withoutCoins === 1 ? "hospital has" : "hospitals have"} no coins left for donors`, tab: "coins" },
        ]}
      />

      <Tabs
        tabs={[
          {
            id: "blood",
            label: "Blood",
            content: (
              <>
                {hospitals.length > 0 && (
                  <Section title="Blood in stock">
                    <StockExplorer hospitals={hospitals.map(({ id, name, stock }) => ({ id, name, stock }))} />
                  </Section>
                )}
      {hospitals.length > 0 && (
        <Section title="Shortage warnings">
          <Shortages shortages={shortages} readyDonors={readyDonors} alerts={alerts} />
        </Section>
      )}
                <Section title="Blood stock by hospital">
                  <StockTable hospitals={hospitals} />
                </Section>
              </>
            ),
          },
          {
            id: "trends",
            label: "Trends",
            content: (
              <>
                <Section title="Donations per month" detail="Blood bags recorded by all hospitals in the last 12 months.">
                  <MonthChart unit="donations" months={months.map(({ month, donations }) => ({ month, value: donations }))} />
                </Section>
                <Section title="Blood used per month" detail="Bags that hospitals gave to patients in the last 12 months.">
                  <MonthChart unit="bags used" months={months.map(({ month, used }) => ({ month, value: used }))} />
                </Section>
              </>
            ),
          },
          {
            id: "places",
            label: "Hospitals and stores",
            content: (
              <>
      <Section title="Hospitals and stores">
        <Table headings={["Name", "Type", "City", "Wallet", "Coins", "Blockchain", ""]}>
          {[...hospitals, ...stores].map((org) => (
            <tr key={org.id}>
              <td>{org.name}</td>
              <td className="capitalize">{org.kind}</td>
              <td>{org.city}</td>
              <td title={org.wallet}>{shortAddress(org.wallet)}</td>
              <td>{org.balance}</td>
              <td>
                {org.registered ? (
                  <Badge tone="good">Registered</Badge>
                ) : (
                  <ActionForm
                    action={registerOrganizationAction.bind(null, org.id)}
                    submitLabel="Register"
                    className=""
                    quiet
                  />
                )}
              </td>
              <td>
                <ActionForm
                  action={removeOrganizationAction.bind(null, org.id)}
                  submitLabel="Remove"
                  confirmText={
                    org.kind === "hospital"
                      ? `Remove ${org.name}? Its records are kept, but its stock no longer counts and its unused coins are destroyed.`
                      : `Remove ${org.name}? Coins it already accepted become a claim for you to pay.`
                  }
                  className=""
                  quiet
                />
              </td>
            </tr>
          ))}
        </Table>
      </Section>
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {(["hospital", "store"] as const).map((kind) => (
          <Section key={kind} title={kind === "hospital" ? "Add a hospital" : "Add a medical store"}>
            <ActionForm action={addOrganizationAction.bind(null, kind)} submitLabel="Add">
              <Field label="Name" name="name" required maxLength={100} />
              <Field label="City" name="city" required maxLength={100} />
              <Field label="Wallet address" name="wallet" required placeholder="0x…" />
            </ActionForm>
          </Section>
        ))}
                </div>
              </>
            ),
          },
          {
            id: "coins",
            label: "Coins",
            count: unpaid.length,
            content: (
              <>
        <Section title="Give coins to a hospital">
          <ActionForm action={mintAction} submitLabel="Create and send coins">
            <Select label="Hospital" name="hospitalId" required>
              {hospitals.filter((org) => org.registered).map(({ id, name }) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </Select>
            <Field label="Amount (THRA)" name="amount" type="number" min={1} max={999999999} required />
          </ActionForm>
        </Section>
        <Section
          title="Store claims"
          detail="Open the PDF, check the sales and pay the store. Then mark the claim as paid."
        >
          {claims.length === 0 ? (
            <Empty>No claims yet.</Empty>
          ) : (
            <Table headings={["Claim", "Store", "Amount", "Proof", "Status"]}>
              {claims.map(({ id, store, amount, paid, refused }) => (
                <tr key={id}>
                  <td>#{id}</td>
                  <td>{names.get(store) ?? shortAddress(store)}</td>
                  <td>{amount} THRA</td>
                  <td>
                    {claimedSales.has(id) ? (
                      <PdfLink id={id}>
                        Open PDF ({claimedSales.get(id)} {claimedSales.get(id) === 1 ? "sale" : "sales"})
                      </PdfLink>
                    ) : (
                      <Badge tone="bad">No sales list</Badge>
                    )}
                  </td>
                  <td>
                    {paid ? (
                      <Badge tone="good">Paid</Badge>
                    ) : refused ? (
                      <>
                        <Badge tone="bad">Refused</Badge>
                        <p className="mt-1 max-w-xs text-sm">{reasons.get(id)}</p>
                      </>
                    ) : (
                      <>
                      <ActionForm
                        action={markClaimPaidAction.bind(null, id)}
                        submitLabel="Mark as paid"
                        confirmText={
                          claimedSales.has(id)
                            ? `Did you check the PDF and pay the store for ${amount} THRA? This only records the payment.`
                            : `This claim has no list of sales. Ask the store for proof first. Did you check it and pay for ${amount} THRA? This only records the payment.`
                        }
                        className=""
                        quiet
                      />
                      {canRefuse && (
                        <details className="mt-2">
                          <summary className="text-sm font-medium text-blood-700">Refuse</summary>
                          <ActionForm
                            action={refuseClaimAction.bind(null, id)}
                            submitLabel="Refuse claim"
                            confirmText={`Refuse claim #${id} for ${amount} THRA? The store gets its coins back and can claim again. This can’t be undone.`}
                            className="mt-2 grid gap-2"
                            quiet
                          >
                            <Field label="Reason (the store sees it)" name="reason" required maxLength={300} />
                          </ActionForm>
                        </details>
                      )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Section>
                {fees && (
                  <Section title="Fee wallet">
                    <p>
                      {formatEther(fees.balance).slice(0, 8)} ETH left on {NETWORK_NAME}
                    </p>
                    <p className="mt-1 text-sm break-all text-stone-600">
                      {fees.address} pays the network fee whenever someone confirms an action. It
                      cannot move anyone’s coins.
                    </p>
                  </Section>
                )}
              </>
            ),
          },
          {
            id: "donors",
            label: "Lost wallets",
            content: (
              <Section title="Move a donor to a new wallet">
                <ActionForm action={moveDonorAction} submitLabel="Move donor">
                  <Field label="Donor’s ID card number" name="idNumber" required maxLength={40} />
                  <Field label="ID card number again" name="idNumberAgain" required maxLength={40} />
                  <Field label="New wallet address" name="wallet" required placeholder="0x…" />
                </ActionForm>
                <p className="mt-4 text-sm text-stone-600">
                  Do this only with the donor and their ID card in front of you. Their coins, waiting
                  period and records move to the new wallet, and the old one stops working for good.
                </p>
              </Section>
            ),
          },
          {
            id: "messages",
            label: "Messages",
            content: (
      <Section title="Contact messages">
        {messages.length === 0 ? (
          <Empty>No messages yet.</Empty>
        ) : (
          <PagedList size={8} className="divide-y divide-stone-200">
            {messages.map(({ id, name, email, message, sentOn }) => (
              <li key={id} className="py-4 text-sm first:pt-0">
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <strong className="text-base font-semibold">{name}</strong>
                  <a href={`mailto:${email}`} className="break-all text-blood-700 underline">{email}</a>
                  <span className="text-stone-600 sm:ml-auto">{sentOn}</span>
                </p>
                <p className="mt-1 max-w-3xl break-words whitespace-pre-wrap text-stone-700">{message}</p>
              </li>
            ))}
          </PagedList>
        )}
      </Section>
            ),
          },
          { id: "activity", label: "Blockchain", content: <ActivityList activity={activity} /> },
        ]}
      />
    </>
  );
}

const LEVEL: Record<Level, { label: string; style: string }> = {
  none: { label: "None left", style: "bg-blood-700 text-white" },
  short: { label: "Shortage", style: "bg-blood-100 text-blood-800" },
  uneven: { label: "Move bags", style: "bg-amber-100 text-amber-900" },
  soon: { label: "Low soon", style: "bg-stone-200 text-stone-900" },
};
const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;

function Shortages({
  shortages,
  readyDonors,
  alerts,
}: {
  shortages: Shortage[];
  readyDonors: Stock;
  alerts: SentAlert[];
}) {
  // Donors still see these, although the shortage is over.
  const outdated = alerts.filter((sent) => !shortages.some(({ group }) => group === sent.bloodGroup));
  const leftover = outdated.map((sent) => (
    <div key={sent.id} className="mt-4 text-sm">
      <p className="font-medium">{sent.bloodGroup} is no longer short, but its alert is still open.</p>
      <DonorAlert group={sent.bloodGroup} needed={false} alert={sent} />
    </div>
  ));
  if (shortages.length === 0) {
    return (
      <>
        <p>No shortages. Every hospital has at least {LOW_STOCK} bags of each blood group.</p>
        {leftover}
      </>
    );
  }
  return (
    <>
      <p className="mb-3 text-sm text-stone-600">
        The goal is at least {LOW_STOCK} usable bags of each blood group in every hospital. Moves
        are suggestions: the hospitals must agree first.
      </p>
      <Table headings={["Group", "Warning", "Where", "What to do", "Donor alert"]}>
        {shortages.map(({ group, level, low, moves, missing, expiring }) => (
          <tr key={group} className="align-top">
            <th scope="row" className="text-base">{group}</th>
            <td>
              <span className={`rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap ${LEVEL[level].style}`}>
                {LEVEL[level].label}
              </span>
            </td>
            <td>
              {level === "soon" && <p>In {SOON_DAYS} days, unless restocked:</p>}
              {low.map(({ name, bags }, i) => (
                <p key={i}>{name}: {bags === 0 ? "none" : count(bags, "bag")}</p>
              ))}
            </td>
            <td>
              {moves.map(({ from, to, bags }, i) => (
                <p key={i}>Move {count(bags, "bag")} from {from} to {to}.</p>
              ))}
              {missing > 0 && (
                <p>
                  {count(missing, "more bag")} needed from donors. {group} donors ready:{" "}
                  {readyDonors[group]}.
                </p>
              )}
              {level === "soon" && (
                <p>Ask donors to give soon. {group} donors ready: {readyDonors[group]}.</p>
              )}
              {expiring > 0 && (
                <p className="text-stone-600">
                  Use first: {count(expiring, "bag")} will expire within {SOON_DAYS} days.
                </p>
              )}
            </td>
            <td>
              <DonorAlert
                group={group}
                needed={missing > 0 || level === "soon"}
                alert={alerts.find((sent) => sent.bloodGroup === group)}
              />
            </td>
          </tr>
        ))}
      </Table>
      {leftover}
    </>
  );
}

function DonorAlert({
  group,
  needed,
  alert,
}: {
  group: BloodGroup;
  needed: boolean;
  alert?: SentAlert;
}) {
  if (alert) {
    return (
      <div className="grid gap-2">
        <p>
          Sent {alert.sentOn}. {alert.replies} {alert.replies === 1 ? "donor" : "donors"} replied.
          {alert.enough !== null && (alert.replies >= alert.enough
            ? " That is enough, so donors no longer see it."
            : ` It stops at ${alert.enough}.`)}
        </p>
        <ActionForm
          action={closeShortageAlertAction.bind(null, alert.id)}
          submitLabel="Close alert"
          className=""
          quiet
        />
      </div>
    );
  }
  if (!needed) return "–";
  return (
    <ActionForm
      action={alertShortageAction.bind(null, group)}
      submitLabel="Alert donors"
      confirmText={`Ask ${group} donors who can give now to help? They see it on their page, and those who asked for emails get one.`}
      className=""
      quiet
    />
  );
}

function StockTable({ hospitals }: { hospitals: HospitalStock[] }) {
  if (hospitals.length === 0) return <p>No hospitals yet. Add the first one below.</p>;
  const total = (hospital: HospitalStock) =>
    BLOOD_GROUPS.reduce((sum, group) => sum + hospital.stock[group], 0);

  return (
    <>
      <p className="mb-3 text-sm text-stone-600">
        Usable bags only. Untested, rejected, used and expired bags, and bags on
        the way between hospitals, are not counted. “Low” means fewer than {LOW_STOCK}.
      </p>
      <Table
        headings={["Hospital", ...BLOOD_GROUPS, "Total"]}
        footer={
        <tr className="font-semibold">
          <th scope="row">All hospitals</th>
          {BLOOD_GROUPS.map((group) => (
            <td key={group} className="pl-2">
              {hospitals.reduce((sum, hospital) => sum + hospital.stock[group], 0)}
            </td>
          ))}
          <td>{hospitals.reduce((sum, hospital) => sum + total(hospital), 0)}</td>
        </tr>
        }
      >
        {hospitals.map((hospital) => (
          <tr key={hospital.id}>
            <th scope="row" className="font-medium">{hospital.name}</th>
            {BLOOD_GROUPS.map((group) => {
              const low = hospital.stock[group] < LOW_STOCK;
              return (
                <td key={group} className={low ? "bg-blood-50 pl-2 text-blood-800" : "pl-2"}>
                  {hospital.stock[group]}{low && <span className="text-xs"> Low</span>}
                </td>
              );
            })}
            <td className="font-semibold">{total(hospital)}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}
