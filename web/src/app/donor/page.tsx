import type { Metadata } from "next";
import { Suspense } from "react";
import {
  answerAlertAction,
  bookVisitAction,
  cancelOrderAction,
  cancelVisitAction,
  confirmDonationAction,
  disputeDonationAction,
  offerDonationAction,
  payOrderAction,
  updateDonorAction,
} from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { ActivityList } from "@/components/activity";
import { FilterGrid } from "@/components/filter-grid";
import { ItemPhoto } from "@/components/item-photo";
import logo from "@/components/logo.png";
import { VisitPicker } from "@/components/visit-picker";
import { AutoRefresh, CopyButton, Counter } from "@/components/live";
import { Tabs } from "@/components/tabs";
import {
  Badge,
  BloodGroupField,
  Empty,
  Field,
  Loading,
  PageTitle,
  Section,
  Select,
  Table,
} from "@/components/ui";
import { listActivity } from "@/lib/activity";
import { URGENCY } from "@/lib/blood-groups";
import { coinBalance, hasRefunds, isRefunded, rewardState } from "@/lib/chain";
import { getDb } from "@/lib/db";
import { currentDeferral, listOwnDonations, ownOffer, waitingUntil } from "@/lib/donors";
import { WAIT_DAYS } from "@/lib/eligibility";
import { listDonorAlerts } from "@/lib/find-blood";
import { listOrganizations } from "@/lib/organizations";
import { getTranslator } from "@/lib/server-language";
import { listOrders, listShopItems, stockLabel, syncRefunds } from "@/lib/shop";
import { requireRole } from "@/lib/viewer";
import { freeVisits } from "@/lib/visits";

export const metadata: Metadata = { title: "Donor | ThraCoin" };

export default function DonorPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const { donor, wallet } = await requireRole("donor");
  const t = await getTranslator();
  const db = await getDb();
  await syncRefunds(db, { donorId: donor.id }, isRefunded);
  const [balance, waiting, deferral, offer, donations, hospitals, alerts, items, orders, activity, refunds] =
    await Promise.all([
    coinBalance(wallet),
    waitingUntil(db, donor),
    currentDeferral(db, donor.id),
    ownOffer(db, donor.id),
    listOwnDonations(db, donor.id),
    listOrganizations(db, "hospital"),
    listDonorAlerts(db, donor),
    listShopItems(db),
    listOrders(db, { donorId: donor.id }),
    listActivity(db, wallet),
    hasRefunds(),
  ]);
  const visits = offer && !waiting && !deferral ? await freeVisits(db, offer.hospitalId) : [];
  const hospitalOptions = hospitals.map(({ id, name, city }) => (
    <option key={id} value={id}>{name}, {city}</option>
  ));
  const unpaid = orders.filter((order) => order.status === "pending");
  const daysLeft = waiting
    ? Math.max(1, Math.ceil((Date.parse(waiting) - new Date().getTime()) / (24 * 60 * 60 * 1000)))
    : 0;
  const deferred =
    deferral &&
    `${deferral.hospital} recorded that you can’t donate${deferral.until ? ` until ${deferral.until}` : ""}. Please contact them if you have questions.`;
  const rewards = await Promise.all(
    donations.map(({ chainId, disputed }) => (chainId && !disputed ? rewardState(chainId) : "none")),
  );
  const given = donations.filter(({ disputed }) => !disputed).length;
  const unconfirmed = donations.filter((_, i) => rewards[i] === "pending");

  return (
    <>
      <AutoRefresh />
      <PageTitle title={`Hello, ${donor.name}`} detail={`Blood group ${donor.bloodGroup}`} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section className="relative animate-rise overflow-hidden rounded-2xl bg-blood-700 p-6 text-white shadow-lg sm:p-8 lg:col-span-3">
          <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute -top-12 -right-14 size-44 sm:top-auto sm:-right-10 sm:-bottom-16 sm:size-72">
            <circle cx="100" cy="100" r="96" fill="var(--color-blood-800)" />
            <circle cx="100" cy="100" r="68" fill="white" />
            <image href={logo.src} x="38" y="38" width="124" height="124" />
          </svg>
          <div className="relative">
            <h2 className="text-blood-100">{t("Your ThraCoin")}</h2>
            <p className="mt-1 text-5xl font-semibold tracking-tight tabular-nums">
              <Counter value={balance} unit=" THRA" />
            </p>
            <p className="mt-8 text-sm text-blood-100">{t("Your shop code")}</p>
            <p className="mt-1 flex items-center gap-4">
              <strong className="text-2xl tracking-widest tabular-nums">{donor.shopCode}</strong>
              <CopyButton text={donor.shopCode} label="Copy your shop code" />
            </p>
            <p className="mt-2 max-w-64 text-sm text-blood-100">{t("Show it at a store to pay with your coins.")}</p>
          </div>
        </section>

        <section className="flex animate-rise items-center gap-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-900/5 lg:col-span-2">
          <svg viewBox="0 0 100 100" className="size-32 shrink-0 -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r="42" fill="none" stroke="#e7e5e4" strokeWidth="10" />
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke={deferral ? "#a8a29e" : daysLeft ? "var(--color-coin)" : "#059669"}
              strokeWidth="10"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={`${Math.max(1, 100 * (1 - daysLeft / WAIT_DAYS[donor.sex]))} 100`}
            />
          </svg>
          <div>
            <h2 className="text-xl font-semibold">
              {deferral
                ? "You can’t donate now"
                : daysLeft
                  ? `${daysLeft} ${daysLeft === 1 ? "day" : "days"} to go`
                  : "You can donate now"}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              {deferred
                ? deferred
                : waiting
                ? `Your body is making new blood. You can offer again from ${waiting}.`
                : "Choose a hospital below to offer your blood."}
            </p>
            <p className="mt-3 text-sm font-medium">
              {given} {given === 1 ? "donation" : "donations"} so far
            </p>
          </div>
        </section>
      </div>

      {unconfirmed.map(({ id, hospital, donatedOn }) => (
        <section key={id} className="flex animate-rise flex-wrap items-center gap-5 rounded-2xl bg-coin p-6 text-blood-950">
          <div className="min-w-56 grow">
            <h2 className="text-lg font-semibold">Did you donate blood at {hospital}?</h2>
            <p>Recorded on {donatedOn}. Confirm it to get your ThraCoin.</p>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <ActionForm action={confirmDonationAction.bind(null, id)} submitLabel="Yes, I donated" className="" />
            <ActionForm
              action={disputeDonationAction.bind(null, id)}
              submitLabel="This wasn’t me"
              confirmText={`Are you sure you did not donate at ${hospital} on ${donatedOn}? The hospital gets the ThraCoin back and must check the blood. This can’t be undone.`}
              className=""
              quiet
            />
          </div>
        </section>
      ))}

      {alerts.length > 0 && (
        <Section title="Hospitals that need your help">
          <ul className="grid gap-5">
            {alerts.map(({ id, hospital, city, urgency, message }) => (
              <li key={id} className="rounded-2xl bg-blood-50 p-5">
                <p className="font-medium">{hospital ? `${hospital}, ${city}` : "Ministry of Health"} · {URGENCY[urgency]}</p>
                <p className="my-2 break-words whitespace-pre-wrap">{message}</p>
                <ActionForm
                  action={answerAlertAction.bind(null, id)}
                  submitLabel="I can help"
                  className="grid gap-4"
                >
                  {!hospital && (
                    <Select label={t("Hospital")} name="hospitalId" required>
                      {hospitalOptions}
                    </Select>
                  )}
                </ActionForm>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-stone-600">
            “I can help” shares your name, blood group, city and phone number with that hospital only. It
            replaces any earlier offer.
          </p>
        </Section>
      )}

      {unpaid.map((order) => (
        <section key={order.id} className="flex animate-rise flex-wrap items-center gap-5 rounded-2xl bg-coin p-6 text-blood-950">
          <div className="min-w-56 grow">
            <h2 className="text-lg font-semibold">{order.store} asks you to pay</h2>
            <p>{order.quantity} × {order.item}</p>
          </div>
          <p className="text-3xl font-semibold">{order.total} THRA</p>
          <div className="flex items-start gap-2">
            <ActionForm action={payOrderAction.bind(null, order.id)} submitLabel={t("Pay now")} className="" />
            <ActionForm action={cancelOrderAction.bind(null, order.id)} submitLabel={t("Cancel")} className="" quiet />
          </div>
        </section>
      ))}

      <Tabs
        tabs={[
          {
            id: "items",
            label: t("Medical items"),
            content: (
      <Section
        title={t("What you can get with ThraCoin")}
        detail={`To get an item, visit the store that has it. Some medicines need a prescription, which the store must check. ${
          refunds
            ? "If a store can’t give you an item you paid for, it can refund your coins."
            : "Payments in ThraCoin can’t be refunded in the app."
        }`}
      >
        {items.length === 0 ? (
          <Empty>No store has added items yet.</Empty>
        ) : (
          <FilterGrid
            switchLabel="Only what I can afford"
            items={items.map((item) => ({
              id: item.id,
              text: `${item.name} ${item.store} ${item.city}`,
              category: item.category,
              match: item.stock > 0 && item.price <= balance,
              card: (
                <>
                <ItemPhoto item={item} />
                <div className="flex grow flex-col gap-1 p-4 text-sm">
                  <h3 className="text-base font-semibold">{item.name}</h3>
                  <p className="text-stone-600">
                    {item.category} · {item.store}, {item.city}
                  </p>
                  <p className="mt-1 text-lg font-semibold">{item.price} THRA</p>
                  <p className={item.stock === 0 ? "font-medium text-blood-700" : ""}>
                    {stockLabel(item.stock)}
                  </p>
                  {item.price > balance && (
                    <p className="text-stone-600">You need {item.price - balance} more THRA</p>
                  )}
                </div>
                </>
              ),
            }))}
          />
        )}
      </Section>
            ),
          },
          {
            id: "donate",
            label: t("Donate"),
            content: (
              <>
        <Section title={t("Donate blood")}>
          {offer && (
            <div className="mb-6">
              <p>
                You offered to donate at <strong>{offer.hospital}</strong>. Its staff can see your phone number.
              </p>
              {offer.visitAt && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-blood-50 p-5">
                  <p className="text-lg font-semibold">Your visit: {offer.visitAt}</p>
                  <ActionForm action={cancelVisitAction} submitLabel={t("Cancel visit")} className="" quiet />
                </div>
              )}
              {visits.length > 0 ? (
                <details className="mt-4" open={!offer.visitAt}>
                  <summary className="font-medium text-blood-700">
                    {t(offer.visitAt ? "Change the time" : "Book a time")}
                  </summary>
                  <ActionForm
                    action={bookVisitAction}
                    submitLabel={t(offer.visitAt ? "Change visit" : "Book visit")}
                    className="mt-4 grid gap-4 sm:grid-cols-2"
                  >
                    <VisitPicker visits={visits} />
                  </ActionForm>
                </details>
              ) : (
                !waiting && !deferral && !offer.visitAt && (
                  <p className="mt-2 text-stone-600">There are no times to book online. The staff will call you.</p>
                )
              )}
            </div>
          )}
          {deferred ? (
            <p>{deferred}</p>
          ) : waiting ? (
            <p>Thank you for donating. You can offer again from {waiting}.</p>
          ) : (
            <ActionForm
              action={offerDonationAction}
              submitLabel={t(offer ? "Change hospital" : "Offer to donate")}
            >
              <Select label={t("Hospital")} name="hospitalId" required>
                {hospitalOptions}
              </Select>
            </ActionForm>
          )}
        </Section>
      <Section title={t("Your donations")}>
        {donations.length === 0 ? (
          <Empty>None yet. Your first donation will appear here.</Empty>
        ) : (
          <Table headings={["Date", "Hospital", "Your blood", "ThraCoin"]}>
            {donations.map(({ id, hospital, donatedOn, used, disputed }, i) => (
              <tr key={id}>
                <td>{donatedOn}</td>
                <td>{hospital}</td>
                <td>
                  {disputed
                    ? "You said this wasn’t you"
                    : used
                      ? "Used to help someone"
                      : "Received by the hospital"}
                </td>
                <td>
                  {disputed ? (
                    "–"
                  ) : rewards[i] === "confirmed" ? (
                    <Badge tone="good">{t("Received")}</Badge>
                  ) : rewards[i] === "pending" ? (
                    <Badge tone="wait">Confirm it above</Badge>
                  ) : (
                    <>
                      <Badge tone="wait">Not sent yet</Badge>
                      <ActionForm
                        action={disputeDonationAction.bind(null, id)}
                        submitLabel="This wasn’t me"
                        confirmText={`Are you sure you did not donate at ${hospital} on ${donatedOn}? The hospital must then check the blood. This can’t be undone.`}
                        className="mt-2"
                        quiet
                      />
                    </>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
              </>
            ),
          },
          {
            id: "purchases",
            label: t("Purchases"),
            content: (
              <Section title={t("Your purchases")}>
                {orders.length === 0 ? (
                  <Empty>None yet. Visit a store and show your shop code.</Empty>
                ) : (
                  <Table headings={["Order", "Item", "Store", "Total", "Date", "Status"].map(t)}>
                    {orders.map((order) => (
                      <tr key={order.id}>
                        <td>#{order.id}</td>
                        <td>{order.quantity} × {order.item}</td>
                        <td>{order.store}</td>
                        <td className="whitespace-nowrap">{order.total} THRA</td>
                        <td className="whitespace-nowrap">{order.orderedOn}</td>
                        <td>
                          {order.status === "collected" && <Badge tone="plain">{t("Received")}</Badge>}
                          {order.status === "refunded" && <Badge tone="plain">{t("Refunded")}</Badge>}
                          {order.status === "paid" && <Badge tone="good">{t("Paid")}</Badge>}
                          {order.status === "pending" && <Badge tone="wait">{t("Not paid")}</Badge>}
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Section>
            ),
          },
          {
            id: "details",
            label: t("My details"),
            content: (
              <Section title={t("Edit my details")}>
                <ActionForm action={updateDonorAction} submitLabel={t("Save")}>
                  {/* The key shows the new details once they are saved. */}
                  <div
                    key={[donor.phone, donor.city, donor.email, donor.bloodGroup].join("|")}
                    className="contents"
                  >
                    <Field label={t("Phone number")} name="phone" type="tel" required maxLength={20} defaultValue={donor.phone ?? ""} />
                    <Field label={t("City")} name="city" required maxLength={100} defaultValue={donor.city ?? ""} />
                    <Field label="Email for blood alerts (optional)" name="email" type="email" maxLength={200} defaultValue={donor.email ?? ""} />
                    {donations.length === 0 && (
                      <BloodGroupField
                        label="Blood group (the hospital will confirm it)"
                        defaultValue={donor.bloodGroup}
                      />
                    )}
                  </div>
                </ActionForm>
                <div className="mt-4 grid gap-2 text-sm text-stone-600">
                  {donations.length > 0 && (
                    <p>
                      Your blood group is {donor.bloodGroup}. A hospital tested it when you donated,
                      so it can’t be changed here.
                    </p>
                  )}
                  <p>
                    We email you only when your blood is needed and you can donate, through an email
                    service. Hospitals never see your address. To stop the emails, clear it and save.
                  </p>
                </div>
              </Section>
            ),
          },
          { id: "activity", label: "Blockchain", content: <ActivityList activity={activity} /> },
        ]}
      />
    </>
  );
}
