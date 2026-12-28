import { Contract, EventLog, isError, JsonRpcProvider, ZeroAddress, ZeroHash } from "ethers";
import type { OrgKind } from "./organizations.ts";
import type { Payable, Payment } from "./shop.ts";
import {
  CHAIN_ID,
  LOCAL_RPC_URL,
  THRACOIN_ABI,
  THRACOIN_ADDRESS,
  type Tx,
} from "./thracoin.ts";

// Server-only reads. RPC_URL may contain a provider key, so it is never sent to the browser.
export const provider = new JsonRpcProvider(process.env.RPC_URL ?? LOCAL_RPC_URL, CHAIN_ID, {
  staticNetwork: true,
  cacheTimeout: -1,
});
export const coin = new Contract(THRACOIN_ADDRESS, THRACOIN_ABI, provider);

export type Claim = { id: number; store: string; amount: number; paid: boolean; refused: boolean };

let refunds: Promise<boolean> | undefined;

/** Whether the contract can refund sales and refuse claims. Contracts before version 4 cannot. */
export function hasRefunds(): Promise<boolean> {
  refunds ??= coin.sales(ZeroHash).then(
    () => true,
    (error) => {
      if (isError(error, "CALL_EXCEPTION") || isError(error, "BAD_DATA")) return false;
      refunds = undefined; // The blockchain could not be reached, so ask again next time.
      throw error;
    },
  );
  return refunds;
}

/** Whether the store gave the coins for this sale back. */
export async function isRefunded(saleId: string): Promise<boolean> {
  if (!(await hasRefunds())) return false;
  const [paid, sale] = await Promise.all([coin.paidSales(saleId), coin.sales(saleId)]);
  return paid && sale.store === ZeroAddress;
}

export async function chainRole(wallet: string): Promise<"admin" | OrgKind | null> {
  const [owner, role] = await Promise.all([coin.owner(), coin.roleOf(wallet)]);
  if (owner.toLowerCase() === wallet) return "admin";
  return Number(role) === 1 ? "hospital" : Number(role) === 2 ? "store" : null;
}

export async function coinBalance(wallet: string): Promise<number> {
  return Number(await coin.balanceOf(wallet));
}

export async function donationReward(): Promise<number> {
  return Number(await coin.donationReward());
}

/** "none": not sent, or refused. "pending": the donor must still confirm it. */
export type RewardState = "none" | "pending" | "confirmed";

export async function rewardState(chainId: string): Promise<RewardState> {
  const { hospital, confirmed } = await coin.donations(chainId);
  return hospital === ZeroAddress ? "none" : confirmed ? "confirmed" : "pending";
}

/** The wallet that replaced this one, or null. */
export async function movedTo(wallet: string): Promise<string | null> {
  const next: string = await coin.movedTo(wallet);
  return next === ZeroAddress ? null : next.toLowerCase();
}

export async function listClaims(): Promise<Claim[]> {
  const [count, canRefuse] = await Promise.all([coin.claimCount().then(Number), hasRefunds()]);
  const ids = Array.from({ length: count }, (_, i) => count - i);
  return Promise.all(
    ids.map(async (id) => {
      const [claim, refused] = await Promise.all([
        coin.claims(id),
        canRefuse ? coin.refusedClaims(id) : false,
      ]);
      return {
        id,
        store: claim.store.toLowerCase(),
        amount: Number(claim.amount),
        paid: claim.paid,
        refused,
      };
    }),
  );
}

export const currentBlock = () => provider.getBlockNumber();

/** The payment for this order. Its ID is on the blockchain, and can be paid only once. */
export async function findPayments(order: Payable): Promise<Payment[]> {
  const from = order.startBlock + 1;
  if ((await currentBlock()) < from) return [];
  const paid = coin.filters.Redeemed(null, null, null, order.saleId);
  const events = (await coin.queryFilter(paid, from)).filter(
    (event): event is EventLog => event instanceof EventLog,
  );
  return events
    .filter((event) => Number(event.args.amount) === order.total)
    .map(({ transactionHash, index }) => ({ txHash: transactionHash, logIndex: index }));
}

const PROBLEMS: Record<string, string> = {
  WrongRole: "This wallet is not registered on the blockchain for that.",
  AccountNotEligible: "This wallet already has another role or holds coins.",
  DonationAlreadyRecorded: "This reward was already sent.",
  DonationNotPending: "This donation was already confirmed or refused.",
  SaleAlreadyPaid: "This order is already paid.",
  InvalidApproval: "The app's approval is no longer valid. Please try again.",
  DonatedTooRecently: "This donor was already rewarded within the waiting period.",
  ClaimNotPayable: "This claim was already paid or refused.",
  SaleNotRefundable: "This sale was already refunded.",
  OwnableUnauthorizedAccount: "Only the ministry can do that.",
  ERC20InsufficientBalance: "There are not enough coins.",
  InvalidSession: "Your sign-in does not match. Sign out, then connect your wallet again.",
  SessionExpired: "Your sign-in has expired. Sign out, then connect your wallet again.",
  InvalidRequest: "This confirmation is no longer valid. Please try again.",
  RequestAlreadyExecuted: "This was already done.",
};

/** Why the contract refused something, or null if the error is about something else. */
export function explainRevert(error: unknown): string | null {
  if (!isError(error, "CALL_EXCEPTION")) return null;
  return PROBLEMS[error.revert?.name ?? ""] ?? "The blockchain rejected this.";
}

/** Tries a transaction without sending it. Returns the problem, or null if it would work. */
export async function findProblem(tx: Tx): Promise<string | null> {
  try {
    await coin[tx.method].staticCall(...tx.args, { from: tx.from });
    return null;
  } catch (error) {
    const problem = explainRevert(error);
    if (problem) return problem;
    throw error;
  }
}
