import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { verifyTypedData, Wallet } from "ethers";
import { APPROVAL_TYPES, approveDonation, approveSale } from "./approver.ts";
import { DOMAIN } from "./session.ts";

const ID = `0x${"ab".repeat(32)}`;
const [A, B] = ["0x00000000000000000000000000000000000000aa", "0x00000000000000000000000000000000000000bb"];
afterEach(() => {
  delete process.env.APPROVER_PRIVATE_KEY;
});

test("approvals are signed by the app's key, for one donation or sale and a short time", async () => {
  const key = Wallet.createRandom();
  process.env.APPROVER_PRIVATE_KEY = key.privateKey;
  const now = Math.floor(Date.now() / 1000);
  const donation = { donationId: ID, hospital: A, donor: B };
  const { deadline, signature } = await approveDonation(donation, 60);
  assert.ok(deadline >= now + 60 && deadline <= now + 65);
  const types = { DonationApproval: APPROVAL_TYPES.DonationApproval };
  assert.equal(verifyTypedData(DOMAIN, types, { ...donation, deadline }, signature), key.address);
  assert.notEqual(
    verifyTypedData(DOMAIN, types, { ...donation, donor: A, deadline }, signature),
    key.address,
  );

  const sale = { saleId: ID, donor: A, store: B, amount: 5 };
  const paid = await approveSale(sale, 60);
  assert.equal(
    verifyTypedData(
      DOMAIN,
      { SaleApproval: APPROVAL_TYPES.SaleApproval },
      { ...sale, deadline: paid.deadline },
      paid.signature,
    ),
    key.address,
  );
});

test("the local approver is the account that contracts/scripts/local.ts registers", async () => {
  const donation = { donationId: ID, hospital: A, donor: B };
  const { deadline, signature } = await approveDonation(donation, 60);
  const types = { DonationApproval: APPROVAL_TYPES.DonationApproval };
  assert.equal(
    verifyTypedData(DOMAIN, types, { ...donation, deadline }, signature),
    "0xdD2FD4581271e230360230F9337D5c0430Bf44C0",
  );
});
