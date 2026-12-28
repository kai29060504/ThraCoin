import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Interface } from "ethers";
import { listActivity, saveActivity } from "./activity.ts";
import type { Db } from "./db.ts";
import { openTestDb } from "./test-db.ts";
import { InputError } from "./input.ts";
import { nextNonce, readAction, saveNonce } from "./relayer.ts";
import { THRACOIN_ABI } from "./thracoin.ts";

const STORE = "0x00000000000000000000000000000000000000AA";
const SALE = `0x${"ab".repeat(32)}`;
let db: Db;
before(async () => {
  db = await openTestDb();
});
after(() => db.close());

test("only the app's own actions are sent", () => {
  const abi = new Interface([...THRACOIN_ABI, "function transferOwnership(address)"]);
  const pay = abi.encodeFunctionData("redeem", [SALE, STORE, 5, 99, "0x12"]);
  assert.deepEqual(readAction(pay), { method: "redeem", args: [SALE, STORE, 5, 99, "0x12"] });
  for (const data of [
    abi.encodeFunctionData("transferOwnership", [STORE]),
    abi.encodeFunctionData("balanceOf", [STORE]),
    "0x",
    "0x12345678",
    "undefined",
    pay.slice(0, 20),
  ]) {
    assert.throws(() => readAction(data), InputError, data);
  }
});

test("each wallet sees only its own blockchain activity", async () => {
  await saveActivity(db, "0xa", "0x1", "redeem", [SALE, STORE, 5, 99, "0x"]);
  await saveActivity(db, "0xb", "0x2", "claimReimbursement", [5]);
  const [own, ...rest] = await listActivity(db, "0xa");
  assert.deepEqual(rest, []);
  assert.deepEqual([own.hash, own.title, own.detail], [
    "0x1",
    "Pay a medical store",
    "5 THRA to 0x0000…00AA",
  ]);
});

test("two transactions in a row never get the same number", async () => {
  const now = new Date();
  const later = (seconds: number) => new Date(now.getTime() + seconds * 1000);
  assert.equal(await nextNonce(db, "0xfee", 7, now), 7);
  await saveNonce(db, "0xfee", 7, now);
  // The network has not counted it yet.
  assert.equal(await nextNonce(db, "0xfee", 7, later(5)), 8);
  assert.equal(await nextNonce(db, "0xfee", 9, later(5)), 9);
  // After a minute it was lost, so its number is free again.
  assert.equal(await nextNonce(db, "0xfee", 7, later(61)), 7);
  assert.equal(await nextNonce(db, "0xother", 3, later(5)), 3);
});
