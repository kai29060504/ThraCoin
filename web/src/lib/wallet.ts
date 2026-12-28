import {
  BrowserProvider,
  hexlify,
  Interface,
  isError,
  randomBytes,
  Wallet,
  type Eip1193Provider,
} from "ethers";
import {
  DOMAIN,
  REQUEST_TYPES,
  SESSION_TYPES,
  type ActionRequest,
  type Session,
  type SignedAction,
} from "./session";
import { CHAIN_ID, IS_LOCAL_CHAIN, LOCAL_RPC_URL, THRACOIN_ABI, type Tx } from "./thracoin";

// The wallet app (MetaMask) opens only when connecting. There the user signs a 12-hour pass for a
// key made in this browser. That key then signs each action the user confirms in the app.

/** A wallet problem with a message that is safe to show. */
export class WalletError extends Error {}

function wallet(): Eip1193Provider {
  const { ethereum } = window as Window & { ethereum?: Eip1193Provider };
  if (!ethereum) throw new WalletError("No wallet found. Install the MetaMask extension first.");
  return ethereum;
}

/**
 * Phone browsers have no wallet, but the MetaMask app has a browser with one. Gives the link that
 * opens this page there, or null on a computer and inside the app itself.
 */
export function walletAppLink(): string | null {
  const phone = /android|iphone|ipad/i.test(navigator.userAgent);
  if (!phone || /metamask/i.test(navigator.userAgent) || "ethereum" in window) return null;
  return `https://link.metamask.io/dapp/${location.host}${location.pathname}`;
}

function code(error: unknown): number | undefined {
  const { code, data } = error as {
    code?: number;
    data?: { originalError?: { code?: number } };
  };
  return data?.originalError?.code ?? code;
}

async function switchNetwork(ethereum: Eip1193Provider) {
  const chainId = `0x${CHAIN_ID.toString(16)}`;
  try {
    await ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (error) {
    if (code(error) !== 4902 || !IS_LOCAL_CHAIN) throw error;
    // 4902: the wallet does not know this network yet.
    await ethereum.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId,
          chainName: "ThraCoin local",
          rpcUrls: [LOCAL_RPC_URL],
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
        },
      ],
    });
  }
}

function explain(error: unknown): WalletError {
  if (error instanceof WalletError) return error;
  if (code(error) === 4001 || isError(error, "ACTION_REJECTED")) {
    return new WalletError("You cancelled in your wallet.");
  }
  if (code(error) === -32002) {
    return new WalletError("Your wallet is already waiting for you. Open it to continue.");
  }
  console.error(error);
  return new WalletError("The wallet reported an error. Check that it is unlocked.");
}

/** Lets the user choose an account, and returns its address. */
export async function connect(): Promise<string> {
  try {
    const ethereum = wallet();
    try {
      // Shows the account list every time, so that people can change role.
      await ethereum.request({
        method: "wallet_requestPermissions",
        params: [{ eth_accounts: {} }],
      });
    } catch (error) {
      if (code(error) === 4001 || code(error) === -32002) throw error;
      // Some wallets do not have this. The next request asks for permission too.
    }
    const accounts = await ethereum.request({ method: "eth_requestAccounts" });
    if (!accounts[0]) throw new WalletError("Choose an account in your wallet.");
    await switchNetwork(ethereum);
    return accounts[0];
  } catch (error) {
    throw explain(error);
  }
}

export const createKey = () => {
  const { address, privateKey } = Wallet.createRandom();
  return { address, privateKey };
};

export async function signSession(session: Session): Promise<string> {
  try {
    const signer = await new BrowserProvider(wallet()).getSigner(session.wallet);
    return await signer.signTypedData(DOMAIN, SESSION_TYPES, session);
  } catch (error) {
    throw explain(error);
  }
}

// --- The pass, kept in this browser only ---

const STORAGE = "thracoin-pass";
type Pass = { session: Session; signature: string; privateKey: string };

export const savePass = (pass: Pass) => localStorage.setItem(STORAGE, JSON.stringify(pass));
export const deletePass = () => localStorage.removeItem(STORAGE);

/** Signs an action that the user has just confirmed. */
export async function signAction(tx: Tx): Promise<SignedAction> {
  const saved = localStorage.getItem(STORAGE);
  const pass: Pass | null = saved && JSON.parse(saved);
  if (
    !pass ||
    pass.session.wallet.toLowerCase() !== tx.from ||
    pass.session.expires * 1000 < Date.now()
  ) {
    throw new WalletError("Your sign-in has ended. Sign out, then connect your wallet again.");
  }
  const request: ActionRequest = {
    wallet: pass.session.wallet,
    data: new Interface(THRACOIN_ABI).encodeFunctionData(tx.method, tx.args),
    deadline: tx.deadline ?? pass.session.expires,
    salt: hexlify(randomBytes(32)),
  };
  return {
    session: pass.session,
    sessionSignature: pass.signature,
    request,
    requestSignature: await new Wallet(pass.privateKey).signTypedData(
      DOMAIN,
      REQUEST_TYPES,
      request,
    ),
  };
}
