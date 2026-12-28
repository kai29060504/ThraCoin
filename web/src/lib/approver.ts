import { HDNodeWallet, Wallet } from "ethers";
import { InputError } from "./input.ts";
import { DOMAIN } from "./session.ts";
import { IS_LOCAL_CHAIN } from "./thracoin.ts";

// Server only. The contract accepts a donation or payment only with this key's signature, so
// sign nothing before every check has passed. The key can do nothing without the person.

export const APPROVAL_TYPES = {
  DonationApproval: [
    { name: "donationId", type: "bytes32" },
    { name: "hospital", type: "address" },
    { name: "donor", type: "address" },
    { name: "deadline", type: "uint256" },
  ],
  SaleApproval: [
    { name: "saleId", type: "bytes32" },
    { name: "donor", type: "address" },
    { name: "store", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
};

/** On the local blockchain this is one of Hardhat's public test accounts. */
function approver() {
  const key = process.env.APPROVER_PRIVATE_KEY;
  if (key) return new Wallet(key);
  if (!IS_LOCAL_CHAIN) {
    throw new InputError("The app cannot approve this yet. Run npm run setup:sepolia first.");
  }
  const phrase = "test test test test test test test test test test test junk";
  return HDNodeWallet.fromPhrase(phrase, undefined, "m/44'/60'/0'/0/18");
}

type Approval = { deadline: number; signature: string };

async function sign(
  type: keyof typeof APPROVAL_TYPES,
  value: Record<string, string | number>,
  seconds: number,
): Promise<Approval> {
  const deadline = Math.floor(Date.now() / 1000) + seconds;
  const types = { [type]: APPROVAL_TYPES[type] };
  return { deadline, signature: await approver().signTypedData(DOMAIN, types, { ...value, deadline }) };
}

export const approveDonation = (
  donation: { donationId: string; hospital: string; donor: string },
  seconds: number,
) => sign("DonationApproval", donation, seconds);

export const approveSale = (
  sale: { saleId: string; donor: string; store: string; amount: number },
  seconds: number,
) => sign("SaleApproval", sale, seconds);
