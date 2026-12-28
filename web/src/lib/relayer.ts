import { HDNodeWallet, Interface, isError, Wallet } from "ethers";
import type { Signer } from "ethers";
import { InputError } from "./input.ts";
import type { Db, Queries } from "./db.ts";
import { coin, explainRevert, provider } from "./chain.ts";
import type { SignedAction } from "./session.ts";
import { IS_LOCAL_CHAIN, isMethod, THRACOIN_ABI, type Method } from "./thracoin.ts";

// Server only. The fee wallet sends actions that people confirmed in the app and pays the
// network fee. It cannot act for anyone: the contract checks each person's own signatures.

/** On the local blockchain this is one of Hardhat's public test accounts, which has fake ETH. */
function feeWallet(): Signer & { address: string } {
  const key = process.env.RELAYER_PRIVATE_KEY;
  if (key) return new Wallet(key, provider);
  if (!IS_LOCAL_CHAIN) throw new InputError("The app has no fee wallet yet. Run the Sepolia setup.");
  const phrase = "test test test test test test test test test test test junk";
  return HDNodeWallet.fromPhrase(phrase, undefined, "m/44'/60'/0'/0/19").connect(provider);
}

export async function feeWalletStatus(): Promise<{ address: string; balance: bigint } | null> {
  if (!IS_LOCAL_CHAIN && !process.env.RELAYER_PRIVATE_KEY) return null;
  const { address } = feeWallet();
  return { address, balance: await provider.getBalance(address) };
}

const abi = new Interface(THRACOIN_ABI);

/** Which app action a request contains. Anything else is refused. */
export function readAction(data: string): { method: Method; args: (string | number)[] } {
  let call;
  try {
    call = abi.parseTransaction({ data });
  } catch {
    // Handled like an unknown function.
  }
  if (!call || !isMethod(call.name)) throw new InputError("This action is not allowed.");
  return {
    method: call.name,
    args: [...call.args].map((arg) => (typeof arg === "bigint" ? Number(arg) : String(arg))),
  };
}

const SEND_TURN = 3;

/** Transactions go out one at a time, also from several servers, so that two never get the same number. */
export async function nextNonce(
  tx: Queries,
  wallet: string,
  pending: number,
  now: Date = new Date(),
): Promise<number> {
  // Some networks are slow to count our previous transaction.
  const { rows } = await tx.query<{ nonce: number }>(
    "select nonce from fee_wallet where wallet = $1 and sent_at > $2",
    [wallet, new Date(now.getTime() - 60_000)],
  );
  return Math.max(pending, (rows[0]?.nonce ?? -1) + 1);
}

export async function saveNonce(tx: Queries, wallet: string, nonce: number, now: Date = new Date()) {
  await tx.query(
    `insert into fee_wallet (wallet, nonce, sent_at) values ($1, $2, $3)
     on conflict (wallet) do update set nonce = excluded.nonce, sent_at = excluded.sent_at`,
    [wallet, nonce, now],
  );
}

const send = (db: Db, action: SignedAction) =>
  db.transaction(async (tx) => {
    const wallet = feeWallet();
    const pending = await provider.getTransactionCount(wallet.address, "pending");
    const nonce = await nextNonce(tx, wallet.address, pending);
    const sent = await coin.connect(wallet).getFunction("execute")(...callArgs(action), { nonce });
    await saveNonce(tx, wallet.address, nonce);
    return sent;
  }, SEND_TURN);

const callArgs = (action: SignedAction) =>
  [action.session, action.sessionSignature, action.request, action.requestSignature] as const;

/** The action was sent, but it is not known yet whether it reached the blockchain. */
export class PendingError extends InputError {}

/** Sends a confirmed action and waits until it is on the blockchain. Returns its transaction hash. */
export async function relay(db: Db, action: SignedAction): Promise<string> {
  try {
    await coin.getFunction("execute").staticCall(...callArgs(action));
    const sent = await send(db, action);
    try {
      await sent.wait(1, 90_000);
    } catch (error) {
      if (!isError(error, "TIMEOUT")) throw error;
      throw new PendingError(
        "The blockchain is slow. This was sent and may still go through. Check again in a few minutes.",
      );
    }
    return sent.hash;
  } catch (error) {
    if (isError(error, "INSUFFICIENT_FUNDS")) {
      throw new InputError("The app’s fee wallet has no ETH left. The ministry must refill it.");
    }
    const problem = explainRevert(error);
    if (problem) throw new InputError(problem);
    throw error;
  }
}
