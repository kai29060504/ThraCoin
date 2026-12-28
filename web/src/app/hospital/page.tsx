import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  cancelTransferAction,
  correctBloodGroupAction,
  correctIdAction,
  deferDonorAction,
  liftDeferralAction,
  receiveBagAction,
  recordDonationAction,
  removeOfferAction,
  sendBagAction,
  sendRewardAction,
  testResultAction,
  visitHoursAction,
} from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { ActivityList } from "@/components/activity";
import { BloodBags } from "@/components/blood-stock";
import { UseBag } from "@/components/use-bag";
import { AutoRefresh, Counter } from "@/components/live";
import { Tabs } from "@/components/tabs";
import { Todo } from "@/components/todo";
import {
  Badge,
  BloodGroupField,
  buttonStyle,
  Empty,
  Field,
  Figure,
  Loading,
  PageTitle,
  Section,
  Select,
  ServerTable,
  Table,
} from "@/components/ui";
import { listActivity } from "@/lib/activity";
import { listBags, MAX_SHELF_DAYS } from "@/lib/blood-bank";
import { BLOOD_GROUPS, emptyStock, HEALTH_CHECK, LOW_STOCK } from "@/lib/blood-groups";
import { coinBalance, donationReward, rewardState } from "@/lib/chain";
import { listCorrections, REASONS } from "@/lib/corrections";
import { getDb } from "@/lib/db";
import { listDeferrals, listKnownDonors, MAX_DEFERRAL_DAYS } from "@/lib/deferrals";
import { listOffers } from "@/lib/donors";
import { listOrganizations } from "@/lib/organizations";
import { pageFrom } from "@/lib/page-numbers";
import { SOON_DAYS } from "@/lib/shortages";
import { listTransfers } from "@/lib/transfers";
import { requireRole } from "@/lib/viewer";
import { clock, DAYS_AHEAD, getVisitHours, VISIT_MINUTES } from "@/lib/visits";

export const metadata: Metadata = { title: "Hospital | ThraCoin" };

/** Each record needs a look at the blockchain, so only one page of them is loaded. */
const SHOWN = 10;
const STATUS = {
  moving: { tone: "wait", label: "On the way" },
  sent: { tone: "plain", label: "Sent" },
  testing: { tone: "wait", label: "Testing" },
  rejected: { tone: "bad", label: "Rejected" },
  available: { tone: "good", label: "Available" },
  used: { tone: "plain", label: "Used" },
  expired: { tone: "bad", label: "Expired" },
} as const;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const TIMES = Array.from({ length: (24 * 60) / VISIT_MINUTES + 1 }, (_, i) => i * VISIT_MINUTES);

export default function HospitalPage({ searchParams }: PageProps<"/hospital">) {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/hospital">, "searchParams">) {
  const { donor: chosenId, page: wantedPage } = await searchParams;
  const { org, wallet } = await requireRole("hospital");
  const db = await getDb();
  const [bags, offers, knownDonors, deferrals, corrections, transfers, hospitals, balance, reward, activity, hours] = await Promise.all([
    listBags(db, org.id),
    listOffers(db, org.id),
    listKnownDonors(db, org.id),
    listDeferrals(db, org.id),
    listCorrections(db, org.id),
    listTransfers(db, org.id),
    listOrganizations(db, "hospital"),
    coinBalance(wallet),
    donationReward(),
    listActivity(db, wallet),
    getVisitHours(db, org.id),
  ]);
  const page = pageFrom(wantedPage, bags.length, SHOWN);
  const shown = bags.slice((page - 1) * SHOWN, page * SHOWN);
  const rewards = await Promise.all(
    shown.map(({ chainId }) => (chainId ? rewardState(chainId) : "none")),
  );
  const available = bags
    .filter((bag) => bag.status === "available")
    .sort((x, y) => x.expiresOn.localeCompare(y.expiresOn));
  const testing = bags
    .filter((bag) => bag.status === "testing")
    .sort((x, y) => x.expiresOn.localeCompare(y.expiresOn));
  const stock = emptyStock();
  for (const bag of available) stock[bag.bloodGroup]++;

  const low = BLOOD_GROUPS.filter((group) => stock[group] < LOW_STOCK).length;
  const disputed = testing.filter((bag) => bag.disputed).length;
  const incoming = transfers.filter((transfer) => transfer.incoming);
  const outgoing = transfers.filter((transfer) => !transfer.incoming);
  const others = hospitals.filter(({ id }) => id !== org.id);
  /** Two hospitals may use the same bag number. */
  const bagName = ({ bagNumber, from }: { bagNumber: string; from: string | null }) =>
    from ? `${bagNumber} (from ${from})` : bagNumber;
  const chosen = offers.find((donor) => String(donor.id) === chosenId);
  const now = new Date().getTime();
  const dateIn = (days: number) => new Date(now + days * DAY_MS).toISOString().slice(0, 10);
  const today = new Date(now - new Date(now).getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const visitsToday = offers.filter(({ visitAt }) => visitAt?.startsWith(today)).length;
  const soon = available.filter((bag) => bag.expiresOn <= dateIn(SOON_DAYS)).length;

  return (
    <>
      <AutoRefresh />
      <PageTitle title={org.name} detail={`Hospital in ${org.city}`}>
        <Link href="/hospital/find" className={buttonStyle}>Find blood</Link>
      </PageTitle>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Figure icon="coin" label="Coins to give donors" value={<Counter value={balance} unit=" THRA" />} />
        <Figure icon="bag" tab="stock" label="Usable bags" value={<Counter value={available.length} />} />
        <Figure icon="users" tab="donors" label="Donors waiting for you" value={<Counter value={offers.length} />} />
      </div>
      <Todo
        tasks={[
          { count: disputed, text: `${disputed === 1 ? "bag has" : "bags have"} a donor who says it wasn’t them`, tab: "stock", urgent: true },
          { count: visitsToday, text: `${visitsToday === 1 ? "donor has" : "donors have"} booked a visit today`, tab: "donors", urgent: true },
          { count: soon, text: `usable ${soon === 1 ? "bag expires" : "bags expire"} within ${SOON_DAYS} days`, tab: "stock", urgent: true },
          { count: low, text: `blood ${low === 1 ? "group is" : "groups are"} low: find more blood`, href: "/hospital/find" },
          { count: testing.length, text: `${testing.length === 1 ? "bag is" : "bags are"} waiting for test results`, tab: "stock" },
          { count: incoming.length, text: `${incoming.length === 1 ? "bag is" : "bags are"} on the way to you`, tab: "stock" },
          { count: offers.length, text: `${offers.length === 1 ? "donor" : "donors"} offered to donate here`, tab: "donors" },
        ]}
      />
      <Tabs
        tabs={[
          {
            id: "stock",
            label: "Blood stock",
            count: testing.length + incoming.length,
            content: (
              <>
                {incoming.length > 0 && (
                  <Section title="Bags on the way to you">
                    <Table headings={["Bag", "Group", "From", "Sent", "Expires", ""]}>
                      {incoming.map((bag) => (
                        <tr key={bag.id}>
                          <td>{bag.bagNumber}</td>
                          <td>{bag.bloodGroup}</td>
                          <td>{bag.hospital}</td>
                          <td className="whitespace-nowrap">{bag.sentOn}</td>
                          <td className="whitespace-nowrap">{bag.expiresOn}</td>
                          <td className="flex flex-wrap gap-2">
                            <ActionForm
                              action={receiveBagAction.bind(null, bag.id, true)}
                              submitLabel="Arrived safely"
                              confirmText={`Did bag ${bag.bagNumber} (${bag.bloodGroup}) arrive cold, sealed and with the right label? It will be added to your stock.`}
                              className=""
                              quiet
                            />
                            <ActionForm
                              action={receiveBagAction.bind(null, bag.id, false)}
                              submitLabel="Damaged"
                              confirmText={`Reject bag ${bag.bagNumber} (${bag.bloodGroup})? This can’t be undone.`}
                              className=""
                              quiet
                            />
                          </td>
                        </tr>
                      ))}
                    </Table>
                  </Section>
                )}
                {testing.length > 0 && (
                  <Section title="Waiting for test results">
                    <Table headings={["Bag", "Group", "Donated", "Expires", "Lab result"]}>
                      {testing.map((bag) => (
                        <tr key={bag.id}>
                          <td>
                            {bagName(bag)}
                            {bag.disputed && (
                              <p className="text-xs font-medium text-blood-700">
                                The donor says this wasn’t them. Reject it unless you know whose blood it is.
                              </p>
                            )}
                          </td>
                          <td>{bag.bloodGroup}</td>
                          <td className="whitespace-nowrap">{bag.donatedOn}</td>
                          <td className="whitespace-nowrap">{bag.expiresOn}</td>
                          <td className="flex flex-wrap gap-2">
                            <ActionForm
                              action={testResultAction.bind(null, bag.id, true)}
                              submitLabel="Passed"
                              confirmText={`Did bag ${bag.bagNumber} (${bag.bloodGroup}) pass every required lab test? It will be added to stock.`}
                              className=""
                              quiet
                            />
                            <ActionForm
                              action={testResultAction.bind(null, bag.id, false)}
                              submitLabel="Reject"
                              confirmText={`Reject bag ${bag.bagNumber} (${bag.bloodGroup})? This can’t be undone.`}
                              className=""
                              quiet
                            />
                          </td>
                        </tr>
                      ))}
                    </Table>
                    <p className="mt-4 text-sm text-stone-600">
                      These bags are not in stock and can’t be used. The reason for rejecting a bag
                      is not stored here, and the donor does not see the result: tell them in private.
                    </p>
                  </Section>
                )}
                <Section title="Usable bags in stock">
                  <BloodBags stock={stock} />
                </Section>
        <Section title="Use a bag">
          {available.length === 0 ? (
            <Empty>No usable bags in stock.</Empty>
          ) : (
            <UseBag
              bags={available.map((bag) => ({
                id: bag.id,
                bloodGroup: bag.bloodGroup,
                bagNumber: bagName(bag),
                expiresOn: bag.expiresOn,
              }))}
            />
          )}
          <p className="mt-4 text-sm text-stone-600">
            Bags are matched by red cell group only. This does not replace the lab’s cross-match.
            The donor never sees the patient ID.
          </p>
        </Section>
                <Section fold={outgoing.length === 0} title="Send a bag to another hospital" detail="Agree with the other hospital first.">
                  {available.length === 0 || others.length === 0 ? (
                    <p>You need a usable bag and another hospital for this.</p>
                  ) : (
                    <ActionForm action={sendBagAction} submitLabel="Send bag">
                      <Select label="Bag (soonest expiry first)" name="bagId" required>
                        {available.map((bag) => (
                          <option key={bag.id} value={bag.id}>
                            {bag.bloodGroup} · {bagName(bag)} · expires {bag.expiresOn}
                          </option>
                        ))}
                      </Select>
                      <Select label="To" name="toId" required>
                        {others.map(({ id, name, city }) => (
                          <option key={id} value={id}>{name}, {city}</option>
                        ))}
                      </Select>
                    </ActionForm>
                  )}
                  <p className="mt-4 text-sm text-stone-600">
                    The bag leaves your stock now and joins
                    theirs when they confirm it. They see the bag, but not the donor’s name.
                  </p>
                  {outgoing.length > 0 && (
                    <div className="mt-6">
                      <Table headings={["On the way", "Group", "To", "Sent", ""]}>
                        {outgoing.map((bag) => (
                          <tr key={bag.id}>
                            <td>{bag.bagNumber}</td>
                            <td>{bag.bloodGroup}</td>
                            <td>{bag.hospital}</td>
                            <td className="whitespace-nowrap">{bag.sentOn}</td>
                            <td>
                              <ActionForm
                                action={cancelTransferAction.bind(null, bag.id)}
                                submitLabel="Cancel"
                                confirmText={`Is bag ${bag.bagNumber} still in your fridge? Cancel only if it never left.`}
                                className=""
                                quiet
                              />
                            </td>
                          </tr>
                        ))}
                      </Table>
                    </div>
                  )}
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
          <Empty>No offers right now.</Empty>
        ) : (
          <Table headings={["Visit", "Name", "Group (not confirmed)", "City", "Phone", "Answered an alert", ""]}>
            {offers.map((donor) => (
              <tr key={donor.id}>
                <td className="whitespace-nowrap">
                  {donor.visitAt ? (
                    <Badge tone={donor.visitAt.startsWith(today) ? "good" : donor.visitAt < today ? "bad" : "plain"}>
                      {donor.visitAt}
                    </Badge>
                  ) : (
                    "Not booked"
                  )}
                </td>
                <td>{donor.name}</td>
                <td>{donor.bloodGroup}</td>
                <td>{donor.city}</td>
                <td>{donor.phone}</td>
                <td>{donor.answeredAlert ? <Badge tone="good">Yes</Badge> : "–"}</td>
                <td>
                  <Link href={`/hospital?tab=donors&donor=${donor.id}#record`} className="font-medium text-blood-700 underline">
                    Record donation
                  </Link>
                  <ActionForm
                    action={removeOfferAction.bind(null, donor.id)}
                    submitLabel="Didn’t come"
                    confirmText={`Remove ${donor.name} from your list? If they answered an alert, it asks other donors again.`}
                    className="mt-2"
                    quiet
                  />
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
                <Section
                  fold
                  title="Visit times"
                  detail={
                    hours.days.length > 0
                      ? `Donors can book ${hours.days.map((day) => DAYS[day].slice(0, 3)).join(", ")}, ${clock(hours.from)} to ${clock(hours.to)}.`
                      : "Choose when donors can book a visit, so that you don’t have to call each of them."
                  }
                >
                  <ActionForm action={visitHoursAction} submitLabel="Save visit times">
                    <div key={JSON.stringify(hours)} className="contents">
                      <fieldset className="sm:col-span-full">
                        <legend className="text-sm font-medium">Days</legend>
                        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                          {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                            <label key={day} className="flex items-center gap-2">
                              <input type="checkbox" name="days" value={day} defaultChecked={hours.days.includes(day)} className="size-4 accent-blood-700" />
                              {DAYS[day]}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <Select label="From" name="from" required defaultValue={hours.from}>
                        {TIMES.slice(0, -1).map((time) => <option key={time} value={time}>{clock(time)}</option>)}
                      </Select>
                      <Select label="To" name="to" required defaultValue={hours.to}>
                        {TIMES.slice(1).map((time) => <option key={time} value={time}>{clock(time)}</option>)}
                      </Select>
                      <Field label="Donors at the same time" name="places" type="number" min={1} max={50} required defaultValue={hours.places} />
                    </div>
                  </ActionForm>
                  <p className="mt-4 text-sm text-stone-600">
                    One visit is {VISIT_MINUTES} minutes. Donors who chose your hospital can book a free
                    time from tomorrow up to {DAYS_AHEAD} days ahead. With no days, they can’t book.
                  </p>
                </Section>
        <div id="record">
                <Section title="Record a donation">
          <ActionForm action={recordDonationAction} submitLabel="Record donation">
            {/* The key refills the fields when another donor is chosen. */}
            <div key={chosen?.id ?? "new"} className="contents">
              <Field label="Donor name" name="donorName" required maxLength={100} defaultValue={chosen?.name} />
              <Field label="Donor wallet address" name="wallet" required placeholder="0x…" defaultValue={chosen?.wallet} />
              <IdFields />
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
              <fieldset className="grid gap-2 sm:col-span-full">
                <legend className="mb-2 text-sm font-medium">Health check</legend>
                {Object.entries(HEALTH_CHECK).map(([name, label]) => (
                  <label key={name} className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name={name} required className="mt-0.5 size-4 shrink-0 accent-blood-700" />
                    {label}
                  </label>
                ))}
                <p className="text-sm text-stone-600">
                  If any of these is not true, do not take blood. Use “Donor can’t donate” below.
                </p>
              </fieldset>
            </div>
          </ActionForm>
          <p className="mt-4 text-sm text-stone-600">
            The ID number is not stored, only a protected code that recognises the same card again.
            Always use the same kind of card. The donor receives {reward} THRA when
            they confirm the donation on their own page. Only wallet addresses and a random ID go on the
            blockchain.
          </p>
        </Section>
                </div>
                <Section fold title="Correct a blood group" detail="When a lab confirms a different group.">
                  {knownDonors.length === 0 ? (
                    <p>Donors who offered to donate or have donated here can be chosen here.</p>
                  ) : (
                    <ActionForm
                      action={correctBloodGroupAction}
                      submitLabel="Correct"
                      confirmText="Has a lab confirmed the new blood group? All unused bags from this donor, at every hospital, leave the stock until they are tested and labelled again."
                    >
                      <Select label="Donor" name="donorId" required>
                        {knownDonors.map(({ id, name, bloodGroup }) => (
                          <option key={id} value={id}>{name} · now {bloodGroup} · #{id}</option>
                        ))}
                      </Select>
                      <Select label="Reason" name="reason" required>
                        {Object.entries(REASONS).map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </Select>
                      <BloodGroupField label="Correct blood group" />
                    </ActionForm>
                  )}
                </Section>
                <Section fold title="Add or correct an ID card" detail="For donors without one, or after a typing mistake.">
                  {knownDonors.length === 0 ? (
                    <p>Donors who offered to donate or have donated here can be chosen here.</p>
                  ) : (
                    <ActionForm
                      action={correctIdAction}
                      submitLabel="Save ID card"
                      confirmText="Do you have this donor’s ID card in front of you? The change is recorded."
                    >
                      <Select label="Donor" name="donorId" required>
                        {knownDonors.map(({ id, name, hasId }) => (
                          <option key={id} value={id}>{name} · {hasId ? "has ID" : "no ID yet"} · #{id}</option>
                        ))}
                      </Select>
                      <IdFields />
                    </ActionForm>
                  )}
                  <p className="mt-4 text-sm text-stone-600">
                    Do this before you mark a donor without an ID as unable to donate. Otherwise they
                    could register again with another wallet.
                  </p>
                </Section>
                <Section fold title="Donor can’t donate" detail={`Stop a donor for a while or permanently.${deferrals.length > 0 ? ` ${deferrals.length} on the list now.` : ""}`}>
                  {knownDonors.length === 0 ? (
                    <p>Donors who offered to donate or have donated here can be chosen here.</p>
                  ) : (
                    <ActionForm
                      action={deferDonorAction}
                      submitLabel="Save"
                      confirmText="Have you told the donor in private? They will get no alerts and can’t donate at any hospital until this ends."
                    >
                      <Select label="Donor" name="donorId" required>
                        {knownDonors.map(({ id, name, bloodGroup, hasId }) => (
                          <option key={id} value={id}>
                            {name} · {bloodGroup}{hasId ? "" : " · no ID yet"} · #{id}
                          </option>
                        ))}
                      </Select>
                      <Select label="How long" name="length" required>
                        <option value="until">Until the date below</option>
                        <option value="permanent">Permanently</option>
                      </Select>
                      <Field
                        label="Can donate again from (leave empty if permanent)"
                        name="until"
                        type="date"
                        min={dateIn(1)}
                        max={dateIn(MAX_DEFERRAL_DAYS)}
                      />
                    </ActionForm>
                  )}
                  <p className="mt-4 text-sm text-stone-600">
                    Keep the reason in your own medical records, not here. The donor sees your
                    hospital’s name and the date. Other hospitals see only that the donor can’t donate.
                  </p>
                  {deferrals.length > 0 && (
                    <div className="mt-6">
                      <Table headings={["Donor", "Can donate again from", ""]}>
                        {deferrals.map(({ id, name, until }) => (
                          <tr key={id}>
                            <td>{name}</td>
                            <td>{until ?? "Never (permanent)"}</td>
                            <td>
                              <ActionForm
                                action={liftDeferralAction.bind(null, id)}
                                submitLabel="End now"
                                confirmText={`Allow ${name} to donate again? Only do this after a medical decision.`}
                                className=""
                                quiet
                              />
                            </td>
                          </tr>
                        ))}
                      </Table>
                    </div>
                  )}
                </Section>
              </>
            ),
          },
          {
            id: "records",
            label: "Records",
            content: (
              <>
                {corrections.length > 0 && (
                  <Section title="Blood group corrections">
                    <Table headings={["Date", "Donor", "Change", "Reason", "Corrected by", "Your bags"]}>
                      {corrections.map((change) => (
                        <tr key={change.id}>
                          <td className="whitespace-nowrap">{change.madeOn}</td>
                          <td>{change.donor ?? "From another hospital"}</td>
                          <td className="whitespace-nowrap">{change.oldGroup} → {change.newGroup}</td>
                          <td>{REASONS[change.reason]}</td>
                          <td>{change.hospital}</td>
                          <td>
                            {change.bags.map(({ bagNumber, used }) => (
                              <p key={bagNumber}>
                                {bagNumber}{" "}
                                {used && <Badge tone="bad">Used as {change.oldGroup}</Badge>}
                              </p>
                            ))}
                          </td>
                        </tr>
                      ))}
                    </Table>
                    <p className="mt-4 text-sm text-stone-600">
                      If a bag was already used, tell the patient’s doctor at once.
                    </p>
                  </Section>
                )}
      <Section title="Donation records">
        <ServerTable
          headings={["Bag", "Group", "Donor", "Donated", "Expires", "Status", "Patient ID", "Reward"]}
          page={page}
          size={SHOWN}
          total={bags.length}
        >
          {shown.map((bag, i) => (
            <tr key={bag.id}>
              <td>{bag.bagNumber}</td>
              <td>{bag.bloodGroup}</td>
              <td>{bag.donorName ?? `From ${bag.from}`}</td>
              <td className="whitespace-nowrap">{bag.donatedOn}</td>
              <td className="whitespace-nowrap">{bag.expiresOn}</td>
              <td>
                <Badge tone={STATUS[bag.status].tone}>{STATUS[bag.status].label}</Badge>
                {bag.disputed && <p className="mt-1 text-xs font-medium text-blood-700">The donor says this wasn’t them</p>}
                {bag.sentTo && <p className="mt-1 text-xs text-stone-600">to {bag.sentTo}</p>}
                {bag.status === "available" && (
                  <ActionForm
                    action={testResultAction.bind(null, bag.id, false)}
                    submitLabel="Reject"
                    confirmText={`Take bag ${bag.bagNumber} (${bag.bloodGroup}) out of stock and reject it? This can’t be undone.`}
                    className="mt-2"
                    quiet
                  />
                )}
              </td>
              <td>{bag.patientId ? `${bag.patientId}${bag.patientGroup ? ` (${bag.patientGroup})` : ""}` : "–"}</td>
              <td>
                {!bag.chainId || bag.disputed ? (
                  "–"
                ) : rewards[i] === "confirmed" ? (
                  <Badge tone="good">Received</Badge>
                ) : rewards[i] === "pending" ? (
                  <Badge tone="wait">Donor must confirm</Badge>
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
        </ServerTable>
      </Section>
              </>
            ),
          },
          { id: "activity", label: "Blockchain", content: <ActivityList activity={activity} /> },
        ]}
      />
    </>
  );
}

/** Typed twice, because a typing mistake would look like another person. */
function IdFields() {
  return (
    <>
      <Field label="ID card number" name="idNumber" required maxLength={40} />
      <Field label="ID card number again" name="idNumberAgain" required maxLength={40} />
    </>
  );
}
