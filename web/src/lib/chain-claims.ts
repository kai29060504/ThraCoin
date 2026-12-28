import type { PGlite } from "@electric-sql/pglite";
import { coin, hasRefunds, listClaims, type Claim } from "./chain.ts";
import { checkOldSales, linkClaims, listOtherClaims, releaseRefused } from "./claims.ts";

// Connects the claims on the blockchain with the lists of sales in the database.

export const isSalePaid = (saleId: string): Promise<boolean> => coin.paidSales(saleId);

export async function getClaim(id: number): Promise<Pick<Claim, "amount" | "paid" | "refused">> {
  const [{ amount, paid }, refused] = await Promise.all([
    coin.claims(id),
    hasRefunds().then((yes) => (yes ? coin.refusedClaims(id) : false)),
  ]);
  return { amount: Number(amount), paid, refused };
}

/** Reads all claims, newest first, and brings the database up to date with them. */
export async function syncClaims(db: PGlite): Promise<Claim[]> {
  const claims = await listClaims();
  await checkOldSales(db, isSalePaid);
  await linkClaims(db, claims);
  await listOtherClaims(db, claims.filter(({ refused }) => !refused));
  await releaseRefused(db, claims.flatMap(({ id, refused }) => (refused ? id : [])));
  return claims;
}
