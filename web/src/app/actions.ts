"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { saveActivity } from "@/lib/activity";
import { completeSignIn, createSignIn, endSession, SESSION_MS } from "@/lib/auth";
import { draftRequest, type Draft } from "@/lib/ai";
import {
  getReward,
  listHospitalStock,
  markBagUsed,
  recordDonation,
  recordTestResult,
  type Reward,
} from "@/lib/blood-bank";
import { HEALTH_CHECK, LOW_STOCK, MINISTRY_MESSAGE, standardMessage, type BloodGroup } from "@/lib/blood-groups";
import { approveDonation, approveSale } from "@/lib/approver";
import {
  chainRole,
  currentBlock,
  findPayments,
  findProblem,
  isRefunded,
  movedTo,
  rewardState,
} from "@/lib/chain";
import { syncClaims } from "@/lib/chain-claims";
import { claimNotSent, prepareClaim, saveRefusalReason, startSendingClaim } from "@/lib/claims";
import { saveMessage } from "@/lib/contact";
import { getDb, type Db } from "@/lib/db";
import {
  disputeDonation,
  offerDonation,
  ownDonation,
  parseBloodGroup,
  registerDonor,
  removeOffer,
  updateDonor,
} from "@/lib/donors";
import { correctBloodGroup } from "@/lib/corrections";
import { deferDonor, liftDeferral } from "@/lib/deferrals";
import { canMoveDonor, confirmedId, correctId, findDonorById, moveDonor } from "@/lib/donor-id";
import { emailDonors } from "@/lib/email";
import {
  alertEmails,
  answerAlert,
  closeAlert,
  findBlood,
  parseUrgency,
  sendAlert,
  type Found,
} from "@/lib/find-blood";
import { InputError, required, walletAddress, wholeNumber } from "@/lib/input";
import {
  addOrganization,
  getOrganization,
  removeOrganization,
  type OrgKind,
} from "@/lib/organizations";
import {
  addProduct,
  addStock,
  cancelOrder,
  editProduct,
  finishRefund,
  getPayable,
  handOver,
  removeProduct,
  settleOrder,
  startRefund,
  startSale,
  takeStock,
  type Payable,
} from "@/lib/shop";
import { findShortages, SOON_DAYS } from "@/lib/shortages";
import { PendingError, readAction, relay } from "@/lib/relayer";
import { cancelTransfer, receiveBag, sendBag } from "@/lib/transfers";
import { bookVisit, cancelVisit, setVisitHours } from "@/lib/visits";
import type { SignedAction } from "@/lib/session";
import { shortAddress, type Tx } from "@/lib/thracoin";
import { getViewer, HOME, identify, SESSION_COOKIE, type Viewer } from "@/lib/viewer";

/**
 * What a form should do next. `tx` must still be confirmed by the user.
 * `saved` describes what is already stored, even if `tx` then fails.
 */
export type Result = {
  error?: string;
  message?: string;
  saved?: string;
  tx?: Tx;
  /** The transaction, once it is on the blockchain. */
  hash?: string;
  runAgain?: boolean;
  /** An order whose payment should be confirmed after `tx`. */
  checkOrder?: number;
  goTo?: string;
  draft?: Draft;
  found?: Found & { standardMessage: string };
};

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

/** An empty file field sends a file of size 0. */
async function photo(form: FormData): Promise<Uint8Array | undefined> {
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return undefined;
  return new Uint8Array(await file.arrayBuffer());
}

/** How long someone may take to confirm an action. */
const CONFIRM_SECONDS = 15 * 60;

async function run(work: (db: Db) => Promise<Result>): Promise<Result> {
  let result: Result;
  try {
    result = await work(await getDb());
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    console.error(error);
    return { error: "Something went wrong. Is the blockchain running?" };
  }
  if (result.tx) {
    const problem = await findProblem(result.tx).catch((error) => {
      console.error(error);
      return "The blockchain could not be reached.";
    });
    if (problem) {
      result = result.saved
        ? { message: `${result.saved} Blockchain step not done: ${problem}` }
        : { error: problem };
    } else {
      const deadline = Math.floor(Date.now() / 1000) + CONFIRM_SECONDS;
      result.tx = { ...result.tx, deadline };
    }
  }
  refresh();
  return result;
}

/** Every action below that needs a role must start with this check. */
async function as<R extends Viewer["role"]>(role: R) {
  const viewer = await getViewer();
  if (viewer?.role !== role) throw new InputError("Connect the right wallet to do this.");
  return viewer as Extract<Viewer, { role: R }>;
}

// --- Sign-in ---

export async function startSignInAction(address: string, key: string) {
  const host = (await headers()).get("host") ?? "localhost";
  const local = /^localhost(:\d+)?$/.test(host);
  return createSignIn(await getDb(), address, key, `${local ? "http" : "https"}://${host}`);
}

export async function finishSignInAction(nonce: string, signature: string): Promise<Result> {
  return run(async (db) => {
    const { wallet, token } = await completeSignIn(db, nonce, signature);
    const { role } = await identify(wallet);
    (await cookies()).set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_MS / 1000,
      path: "/",
    });
    return { goTo: HOME[role] };
  });
}

export async function signOutAction(): Promise<Result> {
  return run(async (db) => {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (token) await endSession(db, token);
    jar.delete(SESSION_COOKIE);
    return { goTo: "/" };
  });
}

// --- Confirmed actions ---

/** Sends an action that the signed-in person confirmed. The contract checks both signatures. */
export async function sendConfirmedAction(action: SignedAction): Promise<Result> {
  return run(async (db) => {
    const viewer = await getViewer();
    if (!viewer || viewer.wallet !== String(action?.session?.wallet).toLowerCase()) {
      throw new InputError("Connect your wallet again to do this.");
    }
    const { method, args } = readAction(String(action.request?.data));
    const hash =
      method === "claimReimbursement"
        ? await sendClaim(db, viewer, action, Number(args[0]))
        : await relay(db, action);
    // It is already on the blockchain, so a problem here must not look like a failure.
    await saveActivity(db, viewer.wallet, hash, method, args).catch(console.error);
    return { hash };
  });
}

/** Only sends a claim that has a list of sales for the ministry to check. */
async function sendClaim(db: Db, viewer: Viewer, action: SignedAction, amount: number) {
  if (viewer.role !== "store") throw new InputError("Connect the right wallet to do this.");
  const claim = await startSendingClaim(db, viewer.org.id, amount);
  let hash: string;
  try {
    hash = await relay(db, action);
  } catch (error) {
    if (error instanceof InputError && !(error instanceof PendingError)) {
      await claimNotSent(db, claim);
    }
    throw error;
  }
  // Pages do this too, so a problem here only delays the PDF.
  await syncClaims(db).catch(console.error);
  return hash;
}

// --- Anyone ---

export async function contactAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    await saveMessage(db, {
      name: field(form, "name"),
      email: field(form, "email"),
      message: field(form, "message"),
    });
    return { message: "Thank you. Your message was sent to the ministry." };
  });
}

/**
 * Emails an alert that is already on the website, and says how that went. A problem here must
 * not look like a failed alert, or it would be sent again.
 */
async function emailAlert(
  db: Db,
  hospital: { id: number; name: string } | null,
  bloodGroup: BloodGroup,
  message: string,
): Promise<string> {
  try {
    const sent = await emailDonors(
      await alertEmails(db, hospital?.id ?? null, bloodGroup),
      `${hospital?.name ?? "The Ministry of Health"} is asking for blood donors`,
      message,
    );
    if (sent === null) return "Emails are not set up, so donors see it only on this website.";
    if (sent === 0) return "No matching donor has asked for emails.";
    return `Emailed ${sent} ${sent === 1 ? "donor" : "donors"}.`;
  } catch (error) {
    console.error("Alert emails failed:", error instanceof Error ? error.message : error);
    return "Some or all emails could not be sent, but donors can see it on this website.";
  }
}

// --- Ministry ---

/** Asks donors of a blood group that is short. The server checks that it really is. */
export async function alertShortageAction(group: string): Promise<Result> {
  return run(async (db) => {
    await as("admin");
    const bloodGroup = parseBloodGroup(group);
    const shortage = findShortages(
      await listHospitalStock(db),
      await listHospitalStock(db, SOON_DAYS),
    ).find((found) => found.group === bloodGroup);
    if (!shortage || (shortage.missing === 0 && shortage.level !== "soon")) {
      throw new InputError(`${bloodGroup} does not need more donors now.`);
    }
    await sendAlert(db, null, {
      bloodGroup,
      // For bags that expire soon, nothing is missing yet.
      bags: Math.min(50, shortage.missing || LOW_STOCK),
      urgency: "week",
      message: MINISTRY_MESSAGE,
    });
    return { message: `Alert sent. ${await emailAlert(db, null, bloodGroup, MINISTRY_MESSAGE)}` };
  });
}

export async function closeShortageAlertAction(id: number): Promise<Result> {
  return run(async (db) => {
    await as("admin");
    await closeAlert(db, null, wholeNumber(String(id), "Alert"));
    return { message: "Closed." };
  });
}

const ADD = { hospital: "addHospital", store: "addStore" } as const;
const REMOVE = { hospital: "removeHospital", store: "removeStore" } as const;

export async function addOrganizationAction(kind: OrgKind, form: FormData): Promise<Result> {
  return run(async (db) => {
    const { wallet: from } = await as("admin");
    if (kind !== "hospital" && kind !== "store") throw new InputError("Unknown type.");
    const wallet = await addOrganization(db, kind, {
      name: field(form, "name"),
      city: field(form, "city"),
      wallet: field(form, "wallet"),
    });
    if ((await chainRole(wallet)) === kind) {
      return { message: "Added. It was already registered on the blockchain." };
    }
    return {
      saved: "Saved.",
      tx: { from, method: ADD[kind], args: [wallet], about: field(form, "name") },
      message: "Added and registered on the blockchain.",
    };
  });
}

/** Finishes adding an organization whose blockchain step was cancelled or failed. */
export async function registerOrganizationAction(id: number): Promise<Result> {
  return run(async (db) => {
    const { wallet: from } = await as("admin");
    const org = await getOrganization(db, id);
    if (!org) throw new InputError("This was already removed.");
    return { tx: { from, method: ADD[org.kind], args: [org.wallet], about: org.name }, message: "Registered." };
  });
}

/** Removes it from the blockchain first. The form then runs this again to update our records. */
export async function removeOrganizationAction(id: number): Promise<Result> {
  return run(async (db) => {
    const { wallet: from } = await as("admin");
    const org = await getOrganization(db, id);
    if (!org) throw new InputError("This was already removed.");
    if ((await chainRole(org.wallet)) === org.kind) {
      return { tx: { from, method: REMOVE[org.kind], args: [org.wallet], about: org.name }, runAgain: true };
    }
    await removeOrganization(db, id);
    return { message: "Removed." };
  });
}

export async function mintAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { wallet: from } = await as("admin");
    const org = await getOrganization(db, wholeNumber(field(form, "hospitalId"), "Hospital"));
    if (org?.kind !== "hospital") throw new InputError("Choose a hospital.");
    const amount = wholeNumber(field(form, "amount"), "Amount");
    return {
      tx: { from, method: "mintToHospital", args: [org.wallet, amount], about: org.name },
      message: `Sent ${amount} THRA to ${org.name}.`,
    };
  });
}

export async function markClaimPaidAction(claimId: number): Promise<Result> {
  return run(async () => {
    const { wallet: from } = await as("admin");
    const id = wholeNumber(String(claimId), "Claim");
    return { tx: { from, method: "markClaimPaid", args: [id] }, message: "Marked as paid." };
  });
}

/** The reason is only for the store and the ministry, so it stays off the blockchain. */
export async function refuseClaimAction(claimId: number, form: FormData): Promise<Result> {
  return run(async (db) => {
    const { wallet: from } = await as("admin");
    const id = wholeNumber(String(claimId), "Claim");
    const claim = (await syncClaims(db)).find((known) => known.id === id);
    if (!claim || claim.paid || claim.refused) {
      throw new InputError("This claim was already paid or refused.");
    }
    await saveRefusalReason(db, id, field(form, "reason"));
    return {
      tx: { from, method: "refuseClaim", args: [id] },
      message: "Refused. The store can see your reason.",
    };
  });
}

/**
 * Moves a donor who lost their wallet: first on the blockchain, then, when the form runs this
 * again, in our records.
 */
export async function moveDonorAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { wallet: from } = await as("admin");
    const donor = await findDonorById(
      db,
      confirmedId(field(form, "idNumber"), field(form, "idNumberAgain")),
    );
    const next = walletAddress(field(form, "wallet"));
    await canMoveDonor(db, donor.id, next);
    const moved = await movedTo(donor.wallet);
    if (!moved) {
      return {
        tx: { from, method: "moveWallet", args: [donor.wallet, next], about: donor.name },
        runAgain: true,
      };
    }
    if (moved !== next) {
      throw new InputError(`This donor was already moved to ${moved}. Enter that wallet.`);
    }
    await moveDonor(db, donor.id, next);
    return { message: `${donor.name} now uses the new wallet.` };
  });
}

// --- Hospital ---

/** Only for a donation that passed every check in recordDonation. */
async function rewardTx(from: string, reward: Reward): Promise<Tx> {
  const { chainId, donorWallet } = reward;
  const { deadline, signature } = await approveDonation(
    { donationId: chainId, hospital: from, donor: donorWallet },
    CONFIRM_SECONDS,
  );
  return { from, method: "recordDonation", args: [chainId, donorWallet, deadline, signature] };
}

export async function recordDonationAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { wallet, org } = await as("hospital");
    const reward = await recordDonation(db, org.id, {
      donorName: field(form, "donorName"),
      wallet: field(form, "wallet"),
      sex: field(form, "sex"),
      bloodGroup: field(form, "bloodGroup"),
      bagNumber: field(form, "bagNumber"),
      expiresOn: field(form, "expiresOn"),
      idNumber: confirmedId(field(form, "idNumber"), field(form, "idNumberAgain")),
      healthChecked: Object.keys(HEALTH_CHECK).every((name) => form.get(name) === "on"),
    });
    return {
      saved: "Donation recorded. The bag is waiting for its test results.",
      tx: await rewardTx(wallet, reward),
      message:
        "Donation recorded. The donor gets the ThraCoin when they confirm it on their page. The bag is waiting for its test results.",
    };
  });
}

export async function sendRewardAction(donationId: number): Promise<Result> {
  return run(async (db) => {
    const { wallet, org } = await as("hospital");
    const reward = await getReward(db, org.id, wholeNumber(String(donationId), "Donation"));
    return {
      tx: await rewardTx(wallet, reward),
      message: "Sent. The donor gets the ThraCoin when they confirm it on their page.",
    };
  });
}

export async function deferDonorAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    const length = field(form, "length");
    if (length !== "until" && length !== "permanent") throw new InputError("Choose how long.");
    await deferDonor(
      db,
      org.id,
      wholeNumber(field(form, "donorId"), "Donor"),
      length === "permanent" ? null : field(form, "until"),
    );
    return { message: "Saved. This donor gets no alerts and can't donate at any hospital." };
  });
}

export async function correctBloodGroupAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    const { recheck, used } = await correctBloodGroup(
      db,
      org.id,
      wholeNumber(field(form, "donorId"), "Donor"),
      { bloodGroup: field(form, "bloodGroup"), reason: field(form, "reason") },
    );
    const bags = (n: number) => `${n} ${n === 1 ? "bag" : "bags"}`;
    return {
      message: [
        "Blood group corrected.",
        recheck > 0 && `${bags(recheck)} left the stock to be tested and labelled again.`,
        used > 0 && `Warning: ${bags(used)} from this donor already used. Tell the treating doctors.`,
      ].filter(Boolean).join(" "),
    };
  });
}

export async function correctIdAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    await correctId(
      db,
      org.id,
      wholeNumber(field(form, "donorId"), "Donor"),
      confirmedId(field(form, "idNumber"), field(form, "idNumberAgain")),
    );
    return { message: "ID card saved." };
  });
}

export async function liftDeferralAction(id: number): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    await liftDeferral(db, org.id, wholeNumber(String(id), "Record"));
    return { message: "Ended. The usual waiting period still applies." };
  });
}

export async function removeOfferAction(donorId: number): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    await removeOffer(db, org.id, wholeNumber(String(donorId), "Donor"));
    return { message: "Removed from your list." };
  });
}

export async function visitHoursAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    await setVisitHours(db, org.id, {
      days: form.getAll("days").map(String),
      from: field(form, "from"),
      to: field(form, "to"),
      places: field(form, "places"),
    });
    return { message: "Saved. Visits that are already booked stay as they are." };
  });
}

export async function sendBagAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    const bag = wholeNumber(field(form, "bagId"), "Bag");
    await sendBag(db, org.id, bag, wholeNumber(field(form, "toId"), "Hospital"));
    return { message: "Sent. The other hospital confirms when it arrives." };
  });
}

export async function receiveBagAction(id: number, safe: boolean): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    await receiveBag(db, org.id, wholeNumber(String(id), "Transfer"), safe === true);
    return { message: safe === true ? "Bag added to your stock." : "Bag rejected. Dispose of it." };
  });
}

export async function cancelTransferAction(id: number): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    await cancelTransfer(db, org.id, wholeNumber(String(id), "Transfer"));
    return { message: "Cancelled. The bag is back in your stock." };
  });
}

export async function testResultAction(bagId: number, passed: boolean): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    await recordTestResult(db, org.id, wholeNumber(String(bagId), "Bag"), passed === true);
    return {
      message: passed === true
        ? "Bag added to stock."
        : "Bag rejected. Dispose of it. If the donor should not give blood, tell them in private and record it under Donors.",
    };
  });
}

export async function markBagUsedAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    const bagId = wholeNumber(field(form, "bagId"), "Bag");
    await markBagUsed(db, org.id, bagId, {
      patientId: field(form, "patientId"),
      patientGroup: field(form, "patientGroup"),
      crossMatched: form.get("crossMatched") === "on",
    });
    return { message: "Bag marked as used." };
  });
}

export async function draftRequestAction(note: string, language: string): Promise<Result> {
  return run(async () => {
    const { org } = await as("hospital");
    return {
      draft: await draftRequest(
        required(note, "Description", 500),
        required(language, "Language", 40),
        org,
      ),
    };
  });
}

export async function findBloodAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    const urgency = parseUrgency(field(form, "urgency"));
    const found = await findBlood(db, org, parseBloodGroup(field(form, "bloodGroup")));
    return { found: { ...found, standardMessage: standardMessage(org.name, org.city, urgency) } };
  });
}

export async function sendAlertAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    const bloodGroup = parseBloodGroup(field(form, "bloodGroup"));
    const message = field(form, "message").trim();
    await sendAlert(db, org.id, {
      bloodGroup,
      bags: wholeNumber(field(form, "bags"), "Bags needed"),
      urgency: parseUrgency(field(form, "urgency")),
      message,
    });
    const emailed = await emailAlert(db, org, bloodGroup, message);
    return { message: `Alert sent. ${emailed} Donors who reply appear on your main page.` };
  });
}

export async function closeAlertAction(id: number): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("hospital");
    await closeAlert(db, org.id, wholeNumber(String(id), "Alert"));
    return { message: "Closed." };
  });
}

// --- Donor ---

export async function confirmDonationAction(id: number): Promise<Result> {
  return run(async (db) => {
    const { donor, wallet: from } = await as("donor");
    const { chainId } = await ownDonation(db, donor.id, wholeNumber(String(id), "Donation"));
    if (!chainId) throw new InputError("This donation has no reward.");
    return {
      tx: { from, method: "confirmDonation", args: [chainId] },
      message: "Thank you. You received your ThraCoin.",
    };
  });
}

/** Refuses it on the blockchain first. The form then runs this again to update our records. */
export async function disputeDonationAction(id: number): Promise<Result> {
  return run(async (db) => {
    const { donor, wallet: from } = await as("donor");
    const donation = wholeNumber(String(id), "Donation");
    const { chainId } = await ownDonation(db, donor.id, donation);
    const state = chainId ? await rewardState(chainId) : "none";
    if (state === "confirmed") throw new InputError("You already confirmed this donation.");
    if (chainId && state === "pending") {
      return { tx: { from, method: "cancelDonation", args: [chainId] }, runAgain: true };
    }
    await disputeDonation(db, donor.id, donation);
    return { message: "Removed from your record. The hospital will check whose blood it is." };
  });
}

export async function answerAlertAction(id: number, form: FormData): Promise<Result> {
  return run(async (db) => {
    const { donor } = await as("donor");
    const chosen = field(form, "hospitalId");
    await answerAlert(
      db,
      donor,
      wholeNumber(String(id), "Alert"),
      chosen ? wholeNumber(chosen, "Hospital") : undefined,
    );
    return { message: "Thank you. The hospital can now contact you." };
  });
}

export async function updateDonorAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { donor } = await as("donor");
    await updateDonor(db, donor.id, {
      bloodGroup: field(form, "bloodGroup"),
      city: field(form, "city"),
      phone: field(form, "phone"),
      email: field(form, "email"),
    });
    return { message: "Saved." };
  });
}

export async function registerDonorAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { wallet } = await as("visitor");
    if (await chainRole(wallet)) throw new InputError("This wallet already has another role.");
    const hospitalId = wholeNumber(field(form, "hospitalId"), "Hospital");
    await registerDonor(db, wallet, {
      name: field(form, "name"),
      sex: field(form, "sex"),
      bloodGroup: field(form, "bloodGroup"),
      city: field(form, "city"),
      phone: field(form, "phone"),
      email: field(form, "email"),
      agreed: form.get("agreed") === "on",
    });
    const viewer = await identify(wallet);
    if (viewer.role === "donor") await offerDonation(db, viewer.donor, hospitalId);
    return { goTo: HOME.donor };
  });
}

export async function offerDonationAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { donor } = await as("donor");
    await offerDonation(db, donor, wholeNumber(field(form, "hospitalId"), "Hospital"));
    return { message: "The hospital can now see your offer." };
  });
}

export async function bookVisitAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { donor } = await as("donor");
    const [day, time] = [field(form, "day"), field(form, "time")];
    await bookVisit(db, donor, day, time);
    return { message: `Booked for ${day} at ${time}.` };
  });
}

export async function cancelVisitAction(): Promise<Result> {
  return run(async (db) => {
    const { donor } = await as("donor");
    await cancelVisit(db, donor.id);
    return { message: "Visit cancelled. The hospital can still call you." };
  });
}

async function payTx(from: string, order: Payable): Promise<Tx> {
  const { saleId, storeWallet: store, total: amount } = order;
  const { deadline, signature } = await approveSale(
    { saleId, donor: from, store, amount },
    CONFIRM_SECONDS,
  );
  return { from, method: "redeem", args: [saleId, store, amount, deadline, signature] };
}

/** The donor approves a sale that a store started. Never asks for a second payment. */
export async function payOrderAction(orderId: number): Promise<Result> {
  return run(async (db) => {
    const { donor, wallet } = await as("donor");
    const order = await getPayable(db, wholeNumber(String(orderId), "Order"), {
      donorId: donor.id,
    });
    if (await settleOrder(db, order.id, await findPayments(order))) {
      return { message: "This order is already paid." };
    }
    if (order.status !== "pending") throw new InputError("This order was cancelled.");
    return { tx: await payTx(wallet, order), checkOrder: order.id };
  });
}

/** Runs after the donor pays. The blockchain, not the browser, decides whether it was paid. */
export async function checkOrderAction(orderId: number): Promise<Result> {
  return run(async (db) => {
    const { donor } = await as("donor");
    const order = await getPayable(db, wholeNumber(String(orderId), "Order"), {
      donorId: donor.id,
    });
    // A public network can take a moment to show a new payment.
    for (let attempt = 0; attempt < 5; attempt++) {
      if (await settleOrder(db, order.id, await findPayments(order))) {
        return { message: "Paid. The store can now give you your items." };
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new InputError("Payment not found yet. Reload this page in a minute before paying again.");
  });
}

/** Donors and stores can cancel their own unpaid orders. */
export async function cancelOrderAction(orderId: number): Promise<Result> {
  return run(async (db) => {
    const viewer = await getViewer();
    if (viewer?.role !== "donor" && viewer?.role !== "store") {
      throw new InputError("Connect the right wallet to do this.");
    }
    const party =
      viewer.role === "donor" ? { donorId: viewer.donor.id } : { storeId: viewer.org.id };
    const order = await getPayable(db, wholeNumber(String(orderId), "Order"), party);
    if (await settleOrder(db, order.id, await findPayments(order))) {
      throw new InputError("This order is already paid.");
    }
    await cancelOrder(db, order.id);
    return { message: "Order cancelled." };
  });
}

// --- Store ---

/** Asks a donor at the counter to pay. Only the donor's own wallet can send the coins. */
export async function startSaleAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("store");
    const item = wholeNumber(field(form, "productId"), "Item");
    const quantity = wholeNumber(field(form, "quantity"), "Quantity");
    const block = await currentBlock();
    const id = await startSale(db, org.id, field(form, "shopCode"), item, quantity, block);
    let problem: string | null;
    try {
      const order = await getPayable(db, id, { storeId: org.id });
      problem = await findProblem(await payTx(order.donorWallet, order));
    } catch (error) {
      await cancelOrder(db, id);
      throw error;
    }
    if (problem) {
      await cancelOrder(db, id);
      throw new InputError(`This donor cannot pay for this. ${problem}`);
    }
    return { message: "Ask the donor to open their page and tap “Pay now”." };
  });
}

/** Claims all sales that were paid, handed over and not claimed before. */
export async function claimAction(): Promise<Result> {
  return run(async (db) => {
    const { wallet: from, org } = await as("store");
    const claims = await syncClaims(db);
    const amount = await prepareClaim(db, org.id, claims[0]?.id ?? 0);
    return {
      tx: { from, method: "claimReimbursement", args: [amount] },
      message: `Claimed ${amount} THRA. The ministry can now open the PDF.`,
    };
  });
}

export async function addProductAction(form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("store");
    await addProduct(db, org.id, {
      name: field(form, "name"),
      category: field(form, "category"),
      price: field(form, "price"),
      stock: field(form, "stock"),
      photo: await photo(form),
    });
    return { message: "Item added." };
  });
}

export async function editProductAction(id: number, form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("store");
    await editProduct(db, org.id, wholeNumber(String(id), "Item"), {
      price: field(form, "price"),
      photo: await photo(form),
    });
    return { message: "Saved." };
  });
}

export async function addStockAction(id: number, form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("store");
    const quantity = wholeNumber(field(form, "quantity"), "Quantity");
    await addStock(db, org.id, wholeNumber(String(id), "Item"), quantity);
    return { message: `Added ${quantity}.` };
  });
}

export async function takeStockAction(id: number, form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("store");
    const quantity = wholeNumber(field(form, "quantity"), "Quantity");
    const item = wholeNumber(String(id), "Item");
    await takeStock(db, org.id, item, quantity, field(form, "reason"));
    return { message: `Removed ${quantity}.` };
  });
}

export async function removeProductAction(id: number): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("store");
    await removeProduct(db, org.id, wholeNumber(String(id), "Item"));
    return { message: "Removed." };
  });
}

export async function handOverAction(orderId: number): Promise<Result> {
  return run(async (db) => {
    const { org } = await as("store");
    const id = wholeNumber(String(orderId), "Order");
    const { saleId } = await getPayable(db, id, { storeId: org.id });
    if (await isRefunded(saleId)) {
      await finishRefund(db, id);
      throw new InputError("This sale was refunded. Do not hand over the items.");
    }
    await handOver(db, org.id, id);
    return { message: "Handed over." };
  });
}

/** Gives the coins back on the blockchain, then, when the form runs this again, updates the sale. */
export async function refundOrderAction(orderId: number, form: FormData): Promise<Result> {
  return run(async (db) => {
    const { org, wallet: from } = await as("store");
    const id = wholeNumber(String(orderId), "Order");
    const { saleId, total, donorWallet } = await getPayable(db, id, { storeId: org.id });
    const message = `Refunded ${total} THRA to the donor.`;
    if (await isRefunded(saleId)) {
      await finishRefund(db, id);
      return { message };
    }
    await startRefund(db, org.id, id, field(form, "items") === "stock");
    return {
      tx: {
        from,
        method: "refund",
        args: [saleId],
        about: `Order #${id}, ${total} THRA to ${shortAddress(donorWallet)}`,
      },
      runAgain: true,
      message,
    };
  });
}
