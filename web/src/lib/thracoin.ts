// Shared by the browser and the server, so nothing here may be secret.
// The defaults match the local blockchain started by `npm run local` in contracts/.

export const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337);
export const IS_LOCAL_CHAIN = CHAIN_ID === 31337;
export const LOCAL_RPC_URL = "http://127.0.0.1:8545";
export const THRACOIN_ADDRESS =
  process.env.NEXT_PUBLIC_THRACOIN_ADDRESS ?? "0x5FbDB2315678afecb367f032d93F642f64180aa3";

export const NETWORK_NAME = IS_LOCAL_CHAIN
  ? "Local test blockchain"
  : CHAIN_ID === 11155111
    ? "Sepolia"
    : `Blockchain ${CHAIN_ID}`;
/** The public page for a transaction. A local blockchain has none. */
export const explorerLink = (hash: string) =>
  CHAIN_ID === 11155111 ? `https://sepolia.etherscan.io/tx/${hash}` : null;

export const THRACOIN_ABI = [
  "function execute((string notice, string site, address wallet, address key, uint256 expires, bytes32 nonce) session, bytes sessionSignature, (address wallet, bytes data, uint256 deadline, bytes32 salt) request, bytes requestSignature) returns (bytes)",
  "function owner() view returns (address)",
  "function roleOf(address) view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function donationReward() view returns (uint256)",
  "function donations(bytes32) view returns (address hospital, address donor, uint64 timestamp, uint64 previousAt, bool confirmed, uint256 reward)",
  "function movedTo(address) view returns (address)",
  "function paidSales(bytes32) view returns (bool)",
  // From version 4 of the contract. See hasRefunds in chain.ts.
  "function sales(bytes32) view returns (address donor, address store, uint256 amount)",
  "function refusedClaims(uint256) view returns (bool)",
  "function refund(bytes32)",
  "function refuseClaim(uint256)",
  "error SaleNotRefundable(bytes32)",
  "function claimCount() view returns (uint256)",
  "function claims(uint256) view returns (address store, uint256 amount, bool paid)",
  "function addHospital(address)",
  "function removeHospital(address)",
  "function addStore(address)",
  "function removeStore(address)",
  "function mintToHospital(address, uint256)",
  "function markClaimPaid(uint256)",
  "function recordDonation(bytes32, address, uint256, bytes)",
  "function confirmDonation(bytes32)",
  "function cancelDonation(bytes32)",
  "function redeem(bytes32, address, uint256, uint256, bytes)",
  "function moveWallet(address, address)",
  "function claimReimbursement(uint256) returns (uint256)",
  "event Redeemed(address indexed donor, address indexed store, uint256 amount, bytes32 indexed saleId)",
  "error WrongRole(address)",
  "error AccountNotEligible(address)",
  "error DonationAlreadyRecorded(bytes32)",
  "error DonatedTooRecently(uint256)",
  "error DonationNotPending(bytes32)",
  "error SaleAlreadyPaid(bytes32)",
  "error InvalidApproval()",
  "error ClaimNotPayable(uint256)",
  "error OwnableUnauthorizedAccount(address)",
  "error ERC20InsufficientBalance(address, uint256, uint256)",
  "error InvalidSession()",
  "error SessionExpired()",
  "error InvalidRequest()",
  "error RequestAlreadyExecuted()",
];

const METHODS = [
  "addHospital",
  "removeHospital",
  "addStore",
  "removeStore",
  "mintToHospital",
  "markClaimPaid",
  "refuseClaim",
  "recordDonation",
  "confirmDonation",
  "cancelDonation",
  "redeem",
  "moveWallet",
  "claimReimbursement",
  "refund",
] as const;
export type Method = (typeof METHODS)[number];
export const isMethod = (name: string): name is Method => METHODS.some((known) => known === name);

/** A blockchain action for the user to confirm in the app. */
export type Tx = {
  from: string;
  method: Method;
  args: (string | number)[];
  /** Who or what this is about, shown in the box only. Never sent to the blockchain. */
  about?: string;
  /** When the confirmation stops being valid, by the server's clock. */
  deadline?: number;
};

/** What an action does, in plain words. */
export function describe(
  method: Method,
  args: (string | number)[],
): { title: string; detail: string } {
  const to = (wallet: string | number) => shortAddress(String(wallet));
  switch (method) {
    case "addHospital":
      return { title: "Register a hospital", detail: to(args[0]) };
    case "removeHospital":
      return { title: "Remove a hospital", detail: to(args[0]) };
    case "addStore":
      return { title: "Register a medical store", detail: to(args[0]) };
    case "removeStore":
      return { title: "Remove a medical store", detail: to(args[0]) };
    case "mintToHospital":
      return { title: "Give coins to a hospital", detail: `${args[1]} THRA to ${to(args[0])}` };
    case "markClaimPaid":
      return { title: "Mark a claim as paid", detail: `Claim #${args[0]}` };
    case "refuseClaim":
      return { title: "Refuse a claim", detail: `Claim #${args[0]}` };
    case "refund":
      return { title: "Refund a donor", detail: "The donor gets the ThraCoin back" };
    case "recordDonation":
      return { title: "Reward a donor", detail: `Donation by ${to(args[1])}` };
    case "confirmDonation":
      return { title: "Confirm your donation", detail: "You receive the ThraCoin" };
    case "cancelDonation":
      return { title: "Refuse a donation", detail: "The hospital gets the ThraCoin back" };
    case "moveWallet":
      return { title: "Move a donor to a new wallet", detail: `${to(args[0])} to ${to(args[1])}` };
    case "redeem":
      return { title: "Pay a medical store", detail: `${args[2]} THRA to ${to(args[1])}` };
    case "claimReimbursement":
      return { title: "Claim money from the ministry", detail: `${args[0]} THRA` };
  }
}

export const shortAddress = (wallet: string) => `${wallet.slice(0, 6)}…${wallet.slice(-4)}`;
