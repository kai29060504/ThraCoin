import { HDNodeWallet, Interface, isError, Wallet } from "ethers";
import type { Signer } from "ethers";
import { InputError } from "./input.ts";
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

// Transactions go out one at a time, so that two never get the same number.
const queue = globalThis as typeof globalThis & {
  thraQueue?: Promise<unknown>;
  thraLast?: { nonce: number; at: number };
};

async function send(action: SignedAction) {
  const wallet = feeWallet();
  // Some networks are slow to count our previous transaction.
  const last = queue.thraLast;
  const pending = await provider.getTransactionCount(wallet.address, "pending");
  const nonce = last && Date.now() - last.at < 60_000 ? Math.max(pending, last.nonce + 1) : pending;
  const sent = await coin.connect(wallet).getFunction("execute")(...callArgs(action), { nonce });
  queue.thraLast = { nonce, at: Date.now() };
  return sent;
}

const callArgs = (action: SignedAction) =>
  [action.session, action.sessionSignature, action.request, action.requestSignature] as const;

/** The action was sent, but it is not known yet whether it reached the blockchain. */
export class PendingError extends InputError {}

/** Sends a confirmed action and waits until it is on the blockchain. Returns its transaction hash. */
export async function relay(action: SignedAction): Promise<string> {
  try {
    await coin.getFunction("execute").staticCall(...callArgs(action));
    const turn = (queue.thraQueue ?? Promise.resolve()).then(() => send(action));
    queue.thraQueue = turn.catch(() => {});
    const sent = await turn;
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
