import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { openDb } from "./db.ts";
import { findDonor, registerDonor } from "./donors.ts";
import { InputError } from "./input.ts";
import { addOrganization, removeOrganization } from "./organizations.ts";
import { seedDemoData, seedDemoProducts } from "./seed.ts";
import {
  addProduct,
  addStock,
  cancelOrder,
  editProduct,
  finishRefund,
  getPayable,
  getProductImage,
  handOver,
  listOrders,
  listProducts,
  listShopItems,
  removeProduct,
  settleOrder,
  startRefund,
  startSale,
  syncRefunds,
  takeStock,
} from "./shop.ts";

const wallet = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;
const rejects = (promise: Promise<unknown>, message: RegExp) =>
  assert.rejects(promise, (error) => error instanceof InputError && message.test(error.message));
const payment = (n: number) => ({ txHash: `0x${n}`, logIndex: 0 });
const wipe = () =>
  db.exec("truncate orders, products, donations, donors, organizations restart identity cascade");

let db: PGlite;
let item: number;
const [S1, S2, DONOR, OTHER] = [1, 2, 1, 2];
const only = async () => (await listProducts(db, S1))[0];

const codeOf = async (donor: number) => (await findDonor(db, wallet(10 + donor)))!.shopCode;
const sell = async (donor: number, product: number, quantity: number, block: number) =>
  startSale(db, S1, await codeOf(donor), product, quantity, block);

before(async () => {
  db = await openDb();
});
after(() => db.close());
beforeEach(async () => {
  await wipe();
  await addOrganization(db, "store", { name: "S1", city: "X", wallet: wallet(1) });
  await addOrganization(db, "store", { name: "S2", city: "Y", wallet: wallet(2) });
  for (const n of [11, 12]) {
    await registerDonor(db, wallet(n), {
      name: "D",
      sex: "male",
      bloodGroup: "O+",
      city: "X",
      phone: "1234567",
      email: "",
      agreed: true,
    });
  }
  await addProduct(db, S1, { name: "Kit", category: "Equipment", price: "3", stock: "10" });
  item = (await only()).id;
});

test("a paid order lowers stock and counts as sold; an unpaid one only reserves", async () => {
  const id = await sell(DONOR, item, 4, 7);
  assert.deepEqual([(await only()).stock, (await only()).sold], [6, 0]);
  const { saleId, ...payable } = await getPayable(db, id, { donorId: DONOR });
  assert.match(saleId, /^0x[0-9a-f]{64}$/);
  assert.deepEqual(payable, {
    id,
    status: "pending",
    total: 12,
    startBlock: 7,
    donorWallet: wallet(11),
    storeWallet: wallet(1),
  });
  assert.equal(await settleOrder(db, id, []), false);
  assert.equal(await settleOrder(db, id, [payment(1)]), true);
  assert.deepEqual([(await only()).stock, (await only()).sold], [6, 4]);
  await rejects(cancelOrder(db, id), /no longer be cancelled/);
});

test("one payment cannot pay for two orders", async () => {
  const first = await sell(DONOR, item, 1, 0);
  const second = await sell(DONOR, item, 1, 0);
  assert.equal(await settleOrder(db, first, [payment(1)]), true);
  assert.equal(await settleOrder(db, second, [payment(1)]), false);
  assert.equal(await settleOrder(db, second, [payment(1), payment(2)]), true);
});

test("cancelling returns stock, and a late payment still counts", async () => {
  const id = await sell(DONOR, item, 4, 0);
  await cancelOrder(db, id);
  assert.equal((await only()).stock, 10);
  assert.equal(await settleOrder(db, id, [payment(1)]), true);
  assert.deepEqual([(await only()).stock, (await only()).sold], [6, 4]);
});

test("nobody can order more than is in stock", async () => {
  await rejects(sell(DONOR, item, 11, 0), /Only 10 left/);
  await sell(DONOR, item, 10, 0);
  await rejects(sell(DONOR, item, 1, 0), /out of stock/);
});

test("a price change does not alter existing orders", async () => {
  const id = await sell(DONOR, item, 2, 0);
  await editProduct(db, S1, item, { price: "9" });
  assert.equal((await getPayable(db, id, { donorId: DONOR })).total, 6);
  assert.deepEqual([(await only()).price, (await only()).stock], [9, 8]);
  for (const price of ["0", "-5", "1.5", ""]) {
    await rejects(editProduct(db, S1, item, { price }), /Price/);
  }
});

test("orders belong to one donor and one store", async () => {
  const id = await sell(DONOR, item, 1, 0);
  await rejects(getPayable(db, id, { donorId: OTHER }), /does not exist/);
  await rejects(getPayable(db, id, { storeId: S2 }), /does not exist/);
  assert.deepEqual(await listOrders(db, { donorId: OTHER }), []);
  assert.deepEqual(await listOrders(db, { storeId: S2 }), []);
  await rejects(editProduct(db, S2, item, { price: "1" }), /removed/);
  await rejects(addStock(db, S2, item, 1), /removed/);
  await rejects(takeStock(db, S2, item, 1, "sold"), /removed/);
  await rejects(removeProduct(db, S2, item), /already removed/);
});

test("a sale needs the donor's shop code and the store's own item", async () => {
  const code = await codeOf(DONOR);
  assert.match(code, /^\d{6}$/);
  assert.notEqual(code, await codeOf(OTHER));
  await rejects(startSale(db, S1, "000000", item, 1, 0), /No donor/);
  await rejects(startSale(db, S1, "", item, 1, 0), /No donor/);
  await rejects(startSale(db, S2, code, item, 1, 0), /no longer sold/);
  assert.equal((await only()).stock, 10);
  await startSale(db, S1, ` ${code} `, item, 1, 0);
  assert.equal((await listOrders(db, { donorId: DONOR }))[0].total, 3);
  assert.equal((await listOrders(db, { storeId: S1 }))[0].shopCode, code);
});

test("items are handed over once, after payment, by their own store", async () => {
  const id = await sell(DONOR, item, 1, 0);
  await rejects(handOver(db, S1, id), /not paid/);
  await settleOrder(db, id, [payment(1)]);
  await rejects(handOver(db, S2, id), /not paid/);
  await handOver(db, S1, id);
  await rejects(handOver(db, S1, id), /already handed over/);
  assert.equal((await listOrders(db, { storeId: S1 }))[0].status, "collected");
  assert.equal((await only()).sold, 1);
});

test("removed items and stores cannot be ordered from", async () => {
  await rejects(
    addProduct(db, S1, { name: "kit", category: "Other", price: "1", stock: "1" }),
    /already have/,
  );
  await rejects(
    addProduct(db, S1, { name: "New", category: "Nope", price: "1", stock: "1" }),
    /type/,
  );
  await removeProduct(db, S1, item);
  await rejects(sell(DONOR, item, 1, 0), /no longer sold/);
  await addProduct(db, S1, { name: "Kit", category: "Other", price: "1", stock: "1" });
  assert.equal((await listShopItems(db)).length, 1);
  await removeOrganization(db, S1);
  assert.deepEqual(await listShopItems(db), []);
});

test("demo items are added once, without touching real ones", async () => {
  await seedDemoProducts(db);
  assert.equal((await listShopItems(db)).length, 1);
  await wipe();
  await seedDemoData(db);
  await seedDemoProducts(db);
  await seedDemoProducts(db);
  assert.equal((await listShopItems(db)).length, 6);
});

test("stock can be added and removed, and only shop sales count as sold", async () => {
  await addStock(db, S1, item, 5);
  await takeStock(db, S1, item, 3, "sold");
  await takeStock(db, S1, item, 2, "other");
  const { stock, sold, soldInStore } = await only();
  assert.deepEqual([stock, sold, soldInStore], [10, 3, 3]);
  await rejects(takeStock(db, S1, item, 11, "sold"), /only have 10/);
  await rejects(takeStock(db, S1, item, 1, "nonsense"), /reason/);
  await rejects(addStock(db, S1, item, 999_999_999), /too large/);

  const id = await sell(DONOR, item, 1, 0);
  await settleOrder(db, id, [payment(1)]);
  assert.deepEqual([(await only()).sold, (await only()).soldInStore], [4, 3]);
});

test("photos are checked, kept when only the price changes, and versioned", async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 1]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(await getProductImage(db, item), null);
  assert.equal((await only()).photo, 0);
  await editProduct(db, S1, item, { price: "3", photo: jpeg });
  await editProduct(db, S1, item, { price: "4" });
  assert.equal((await only()).photo, 1);
  const saved = await getProductImage(db, item);
  assert.deepEqual([saved?.type, [...saved!.data]], ["image/jpeg", [...jpeg]]);
  await editProduct(db, S1, item, { price: "4", photo: png });
  assert.equal((await only()).photo, 2);
  assert.equal((await getProductImage(db, item))?.type, "image/png");

  const page = new TextEncoder().encode("<script>alert(1)</script>");
  await rejects(editProduct(db, S1, item, { price: "4", photo: page }), /JPG, PNG or WebP/);
  const huge = new Uint8Array(600_001);
  huge.set(jpeg);
  await rejects(editProduct(db, S1, item, { price: "4", photo: huge }), /too large/);
});

test("a refund brings the items back only if the store says so, and only once", async () => {
  const status = async () => (await listOrders(db, { storeId: S1 })).map((order) => order.status);
  const id = await sell(DONOR, item, 4, 0);
  await rejects(startRefund(db, S1, id, true), /not paid/);
  await settleOrder(db, id, [payment(1)]);
  await rejects(startRefund(db, S2, id, true), /not paid/);
  await startRefund(db, S1, id, true);
  // Started, but not on the blockchain.
  await syncRefunds(db, { storeId: S1 }, async () => false);
  assert.deepEqual([await status(), (await only()).stock], [["paid"], 6]);
  await syncRefunds(db, { donorId: DONOR }, async () => true);
  await finishRefund(db, id);
  assert.deepEqual([await status(), (await only()).stock], [["refunded"], 10]);
  await rejects(handOver(db, S1, id), /not paid/);

  const damaged = await sell(DONOR, item, 2, 0);
  await settleOrder(db, damaged, [payment(2)]);
  await handOver(db, S1, damaged);
  await startRefund(db, S1, damaged, false);
  await finishRefund(db, damaged);
  assert.equal((await only()).stock, 8);
});
