import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { PDFDocument } from "pdf-lib";
import { claimPdf, claimProblems, type ClaimCheck } from "./claim-pdf.ts";
import {
  checkOldSales,
  claimNotSent,
  countClaimedSales,
  getStatement,
  linkClaims,
  listOtherClaims,
  listClaimable,
  prepareClaim,
  refusalReasons,
  releaseRefused,
  saveRefusalReason,
  startSendingClaim,
  type Statement,
} from "./claims.ts";
import { openDb } from "./db.ts";
import { findDonor, registerDonor } from "./donors.ts";
import { InputError } from "./input.ts";
import { addOrganization } from "./organizations.ts";
import { addProduct, handOver, listProducts, settleOrder, startRefund, startSale } from "./shop.ts";

const wallet = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;
const rejects = (promise: Promise<unknown>, message: RegExp) =>
  assert.rejects(promise, (error) => error instanceof InputError && message.test(error.message));
const [S1, S2] = [1, 2];

let db: PGlite;
let code: string;
let payments = 0;

/** One sale of `quantity` kits for 3 THRA each. */
async function sell(quantity: number, step: "unpaid" | "paid" | "handed over", store = S1) {
  const [{ id: product }] = await listProducts(db, store);
  const id = await startSale(db, store, code, product, quantity, 0);
  if (step === "unpaid") return id;
  await settleOrder(db, id, [{ txHash: `0x${++payments}`, logIndex: 0 }]);
  if (step === "handed over") await handOver(db, store, id);
  return id;
}
const claimable = async (store = S1) => (await listClaimable(db, store)).map(({ id }) => id);
const onChain = (id: number, amount: number, store = S1) => ({ id, store: wallet(store), amount });

before(async () => {
  db = await openDb();
});
after(() => db.close());
beforeEach(async () => {
  await db.exec("truncate claims, orders, products, donors, organizations restart identity cascade");
  for (const n of [S1, S2]) {
    await addOrganization(db, "store", { name: `Store ${n}`, city: "X", wallet: wallet(n) });
    await addProduct(db, n, { name: "Kit", category: "Equipment", price: "3", stock: "900" });
  }
  await registerDonor(db, wallet(9), {
    name: "D", sex: "male", bloodGroup: "O+", city: "X", phone: "1234567", email: "", agreed: true,
  });
  code = (await findDonor(db, wallet(9)))!.shopCode;
});

test("only a store's own sales that were paid and handed over can be claimed", async () => {
  await rejects(prepareClaim(db, S1, 0), /no sales/);
  await sell(1, "unpaid");
  await sell(1, "paid");
  const done = await sell(2, "handed over");
  await sell(5, "handed over", S2);
  assert.deepEqual(await claimable(), [done]);
  assert.equal(await prepareClaim(db, S1, 0), 6);
});

test("a sent claim keeps its sales, and they cannot be claimed twice", async () => {
  const first = await sell(1, "handed over");
  await prepareClaim(db, S1, 4);
  const later = await sell(2, "handed over");
  await startSendingClaim(db, S1, 3);
  // An older claim, another store's claim and another amount are not this one.
  await linkClaims(db, [onChain(7, 9), onChain(6, 3, S2), onChain(4, 3)]);
  assert.equal((await countClaimedSales(db)).size, 0);
  await rejects(prepareClaim(db, S1, 7), /still being saved/);
  await linkClaims(db, [onChain(8, 3), onChain(4, 3)]);
  assert.deepEqual([...(await countClaimedSales(db))], [[8, 1]]);
  assert.deepEqual(await claimable(), [later]);

  const statement = await getStatement(db, 8, S1);
  assert.deepEqual([statement?.amount, statement?.sales.map(({ id }) => id)], [3, [first]]);
  assert.ok(await getStatement(db, 8));
  assert.equal(await getStatement(db, 8, S2), null);
  assert.equal(await getStatement(db, 9), null);

  assert.equal(await prepareClaim(db, S1, 8), 6);
});

test("a claim that was not sent can be prepared again with newer sales", async () => {
  await sell(1, "handed over");
  assert.equal(await prepareClaim(db, S1, 0), 3);
  await sell(1, "handed over");
  assert.equal(await prepareClaim(db, S1, 0), 6);
  await rejects(startSendingClaim(db, S1, 3), /changed/);
  const claim = await startSendingClaim(db, S1, 6);
  await rejects(startSendingClaim(db, S1, 6), /changed/);
  await claimNotSent(db, claim);
  assert.equal(await prepareClaim(db, S1, 0), 6);

  // Not known whether it was sent: only once it can no longer arrive.
  await startSendingClaim(db, S1, 6);
  await db.exec("update claims set sent_at = now() - interval '17 minutes'");
  assert.equal(await prepareClaim(db, S1, 0), 6);
});

test("sales paid on an older contract are left out", async () => {
  const [old, current] = [await sell(1, "handed over"), await sell(1, "handed over")];
  await db.exec("update orders set contract = null");
  assert.deepEqual(await claimable(), []);
  const { rows } = await db.query<{ sale_id: string }>("select sale_id from orders where id = $1", [current]);
  await checkOldSales(db, async (saleId) => saleId === rows[0].sale_id);
  assert.deepEqual(await claimable(), [current]);
  assert.notEqual(old, current);
});

test("claims from outside the form get sales only when the amounts match exactly", async () => {
  const [first, second, third] = [
    await sell(1, "handed over"),
    await sell(2, "paid"),
    await sell(1, "handed over"),
  ];
  await prepareClaim(db, S1, 0);
  await listOtherClaims(db, [onChain(1, 5), onChain(2, 99), onChain(3, 9, S2)]);
  assert.equal((await countClaimedSales(db)).size, 0);
  await listOtherClaims(db, [onChain(2, 3), onChain(1, 9)]);
  const lists = [await getStatement(db, 1), await getStatement(db, 2)];
  assert.deepEqual(lists.map((list) => list?.sales.map(({ id }) => id)), [[first, second], [third]]);
  assert.equal(lists[0]?.sales[1].handedOverOn, null);
  assert.deepEqual(await claimable(), []);

  // A sent claim of the same store may be the same one, so nothing is guessed.
  await sell(1, "handed over");
  await prepareClaim(db, S1, 9);
  await startSendingClaim(db, S1, 3);
  await listOtherClaims(db, [onChain(10, 3)]);
  assert.equal((await countClaimedSales(db)).size, 2);
});

const check = (over: Partial<ClaimCheck> = {}): ClaimCheck => ({
  status: "waiting", amount: 3, unpaidSales: [], ...over,
});

test("the PDF warns when the blockchain does not match", async () => {
  await sell(1, "handed over");
  await prepareClaim(db, S1, 0);
  await startSendingClaim(db, S1, 3);
  await linkClaims(db, [onChain(1, 3)]);
  const statement = (await getStatement(db, 1))!;
  assert.deepEqual(claimProblems(statement, check()), []);
  assert.match(claimProblems(statement, check({ amount: 5 })).join(), /is for 5 THRA/);
  assert.match(claimProblems(statement, check({ unpaidSales: [1] })).join(), /order #1/);
  assert.match(claimProblems({ ...statement, amount: 4 }, check({ amount: 4 })).join(), /add up to 3/);
});

test("the PDF handles many sales, long names and other alphabets", async () => {
  const sale = (id: number): Statement["sales"][number] => ({
    id, item: id % 2 ? "Ö".repeat(100) : "རྫོང་ཁ medicine for everyone in the family", quantity: 2,
    total: 6, shopCode: "123456", paidOn: "2026-12-01", handedOverOn: "2026-12-02",
    saleId: "0x1", txHash: `0x${"a".repeat(64)}`,
  });
  const sales = Array.from({ length: 200 }, (_, i) => sale(i + 1));
  const bytes = await claimPdf(
    { chainId: null, store: "ས".repeat(100), city: "X", wallet: wallet(1), amount: 1200, createdOn: "2026-12-03", sales },
    check({ status: "draft", amount: null }),
  );
  assert.ok((await PDFDocument.load(bytes)).getPageCount() > 5);
});

test("the sales of a refused claim can be claimed again, and its list stays", async () => {
  const sale = await sell(2, "handed over");
  await prepareClaim(db, S1, 0);
  await startSendingClaim(db, S1, 6);
  await linkClaims(db, [onChain(1, 6)]);
  await rejects(startRefund(db, S1, sale, true), /already claimed/);
  await rejects(saveRefusalReason(db, 1, " "), /Reason/);
  await saveRefusalReason(db, 1, "Order 1 is missing");
  assert.equal((await refusalReasons(db)).get(1), "Order 1 is missing");

  await releaseRefused(db, [1]);
  assert.deepEqual(await claimable(), [sale]);
  await prepareClaim(db, S1, 1);
  await startSendingClaim(db, S1, 6);
  await linkClaims(db, [onChain(1, 6), onChain(2, 6)]);
  await releaseRefused(db, [1]); // Runs at every visit, and must not touch the new claim.
  assert.deepEqual(await claimable(), []);
  assert.deepEqual([...(await countClaimedSales(db))].sort(), [[1, 1], [2, 1]]);
  for (const id of [1, 2]) {
    assert.deepEqual((await getStatement(db, id, S1))?.sales.map(({ id }) => id), [sale]);
  }
});
