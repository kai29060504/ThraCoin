import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { Interface } from "ethers";
import { listActivity, saveActivity } from "./activity.ts";
import { openDb } from "./db.ts";
import { InputError } from "./input.ts";
import { readAction } from "./relayer.ts";
import { THRACOIN_ABI } from "./thracoin.ts";

const STORE = "0x00000000000000000000000000000000000000AA";
const SALE = `0x${"ab".repeat(32)}`;
let db: PGlite;
before(async () => {
  db = await openDb();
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
