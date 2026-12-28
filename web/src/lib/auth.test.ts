import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { Wallet } from "ethers";
import { completeSignIn, createSignIn, endSession, SESSION_MS, sessionWallet } from "./auth.ts";
import { openDb } from "./db.ts";
import { DOMAIN, SESSION_TYPES, type Session } from "./session.ts";

const owner = Wallet.createRandom();
const ORIGIN = "http://localhost:3000";
const key = Wallet.createRandom().address;
const signed = (session: Session, by = owner) => by.signTypedData(DOMAIN, SESSION_TYPES, session);
let db: PGlite;
before(async () => {
  db = await openDb();
});
after(() => db.close());

test("a signed message starts a session that can be ended", async () => {
  const session = await createSignIn(db, owner.address, key, ORIGIN);
  assert.equal(session.site, ORIGIN);
  assert.equal(session.key, key);
  const { wallet, token } = await completeSignIn(db, session.nonce, await signed(session));
  assert.equal(wallet, owner.address.toLowerCase());
  assert.equal(await sessionWallet(db, token), wallet);
  assert.equal(await sessionWallet(db, "wrong"), null);
  assert.equal(await sessionWallet(db, token, new Date(Date.now() + SESSION_MS + 1000)), null);
  await endSession(db, token);
  assert.equal(await sessionWallet(db, token), null);
});

test("a signature cannot be used twice", async () => {
  const session = await createSignIn(db, owner.address, key, ORIGIN);
  const signature = await signed(session);
  await completeSignIn(db, session.nonce, signature);
  await assert.rejects(completeSignIn(db, session.nonce, signature), /expired/);
});

test("another wallet's signature or nonsense is rejected", async () => {
  for (const bad of [
    (s: Session) => signed(s, Wallet.createRandom()),
    (s: Session) => signed({ ...s, key: owner.address }),
    async () => "0x12",
  ]) {
    const session = await createSignIn(db, owner.address, key, ORIGIN);
    await assert.rejects(completeSignIn(db, session.nonce, await bad(session)), /does not match/);
  }
});

test("sign-in requests expire after five minutes", async () => {
  const session = await createSignIn(db, owner.address, key, ORIGIN);
  const signature = await signed(session);
  const later = new Date(Date.now() + 5 * 60 * 1000 + 1000);
  await assert.rejects(completeSignIn(db, session.nonce, signature, later), /expired/);
});
