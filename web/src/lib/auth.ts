import { createHash, randomBytes } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { getAddress, verifyTypedData } from "ethers";
import { InputError, walletAddress } from "./input.ts";
import { DOMAIN, SESSION_TYPES, type Session } from "./session.ts";

const SIGN_IN_MS = 5 * 60 * 1000;
export const SESSION_MS = 12 * 60 * 60 * 1000;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Creates the message (EIP-712) that the wallet signs once when connecting. It proves who owns the
 * wallet, and lets `key`, which stays in their browser, confirm actions until it expires.
 */
export async function createSignIn(
  db: PGlite,
  address: string,
  key: string,
  origin: string,
  now: Date = new Date(),
): Promise<Session> {
  const wallet = walletAddress(address);
  const session: Session = {
    notice:
      "Sign in to ThraCoin for 12 hours. Actions you confirm on this website will be sent for you. Only sign this on the site you trust.",
    site: new URL(origin).origin,
    wallet: getAddress(wallet),
    key: getAddress(walletAddress(key)),
    expires: Math.floor((now.getTime() + SESSION_MS) / 1000),
    nonce: `0x${randomBytes(32).toString("hex")}`,
  };
  await db.query("delete from sign_ins where expires_at < $1", [now]);
  await db.query(
    "insert into sign_ins (nonce, wallet, message, expires_at) values ($1, $2, $3, $4)",
    [session.nonce, wallet, JSON.stringify(session), new Date(now.getTime() + SIGN_IN_MS)],
  );
  return session;
}

/** Checks the signature and starts a session. Each message works only once. */
export async function completeSignIn(
  db: PGlite,
  nonce: string,
  signature: string,
  now: Date = new Date(),
): Promise<{ wallet: string; token: string }> {
  const { rows } = await db.query<{ wallet: string; message: string; expires_at: Date }>(
    "delete from sign_ins where nonce = $1 returning wallet, message, expires_at",
    [nonce],
  );
  const request = rows[0];
  if (!request || request.expires_at < now) {
    throw new InputError("Sign-in expired. Please connect again.");
  }
  let signer = "";
  let ends = now;
  try {
    const session: Session = JSON.parse(request.message);
    signer = verifyTypedData(DOMAIN, SESSION_TYPES, session, signature).toLowerCase();
    ends = new Date(session.expires * 1000);
  } catch {
    // A malformed signature is handled like a wrong one.
  }
  if (signer !== request.wallet) throw new InputError("The signature does not match this wallet.");

  const token = randomBytes(32).toString("hex");
  await db.query("delete from sessions where expires_at < $1", [now]);
  await db.query("insert into sessions (token_hash, wallet, expires_at) values ($1, $2, $3)", [
    hash(token),
    request.wallet,
    ends,
  ]);
  return { wallet: request.wallet, token };
}

export async function sessionWallet(
  db: PGlite,
  token: string,
  now: Date = new Date(),
): Promise<string | null> {
  const { rows } = await db.query<{ wallet: string }>(
    "select wallet from sessions where token_hash = $1 and expires_at > $2",
    [hash(token), now],
  );
  return rows[0]?.wallet ?? null;
}

export async function endSession(db: PGlite, token: string): Promise<void> {
  await db.query("delete from sessions where token_hash = $1", [hash(token)]);
}
