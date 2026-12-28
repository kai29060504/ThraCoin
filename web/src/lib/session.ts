import { CHAIN_ID, THRACOIN_ADDRESS } from "./thracoin.ts";

// Shared by the browser and the server. Must match Session and Request in ThraCoinV3.sol.

/** A pass: signed once in the wallet app, it lets `key` confirm actions until `expires`. */
export type Session = {
  notice: string;
  site: string;
  wallet: string;
  key: string;
  /** Seconds since 1970. */
  expires: number;
  nonce: string;
};
/** One action the user confirmed. `data` is the encoded contract call. */
export type ActionRequest = { wallet: string; data: string; deadline: number; salt: string };
export type SignedAction = {
  session: Session;
  sessionSignature: string;
  request: ActionRequest;
  requestSignature: string;
};

export const DOMAIN = {
  name: "ThraCoin",
  version: "1",
  chainId: CHAIN_ID,
  verifyingContract: THRACOIN_ADDRESS,
};
export const SESSION_TYPES = {
  Session: [
    { name: "notice", type: "string" },
    { name: "site", type: "string" },
    { name: "wallet", type: "address" },
    { name: "key", type: "address" },
    { name: "expires", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
};
export const REQUEST_TYPES = {
  Request: [
    { name: "wallet", type: "address" },
    { name: "data", type: "bytes" },
    { name: "deadline", type: "uint256" },
    { name: "salt", type: "bytes32" },
  ],
};
