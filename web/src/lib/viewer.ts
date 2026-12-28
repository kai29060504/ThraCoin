import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { sessionWallet } from "./auth";
import { chainRole } from "./chain";
import { getDb } from "./db";
import { findDonor, type Donor } from "./donors";
import { findOrganization, type Organization } from "./organizations";

export const SESSION_COOKIE = "thra_session";

export type Viewer =
  | { role: "admin"; wallet: string }
  | { role: "hospital"; wallet: string; org: Organization }
  | { role: "store"; wallet: string; org: Organization }
  | { role: "donor"; wallet: string; donor: Donor }
  | { role: "visitor"; wallet: string };

export const HOME: Record<Viewer["role"], string> = {
  admin: "/ministry",
  hospital: "/hospital",
  store: "/store",
  donor: "/donor",
  visitor: "/donate",
};

export const signedInWallet = cache(async (): Promise<string | null> => {
  await connection(); // Never check a session while pages are being pre-rendered.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? sessionWallet(await getDb(), token) : null;
});

/** The blockchain decides who is the ministry, a hospital or a store. */
export async function identify(wallet: string): Promise<Viewer> {
  const db = await getDb();
  const role = await chainRole(wallet);
  if (role === "admin") return { role, wallet };
  if (role) {
    const org = await findOrganization(db, wallet);
    if (org?.kind === role) return { role, wallet, org };
    return { role: "visitor", wallet };
  }
  const donor = await findDonor(db, wallet);
  return donor ? { role: "donor", wallet, donor } : { role: "visitor", wallet };
}

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const wallet = await signedInWallet();
  return wallet ? identify(wallet) : null;
});

type ViewerWith<R extends Viewer["role"]> = Extract<Viewer, { role: R }>;

/** For pages: sends anyone without this role to their own page. */
export async function requireRole<R extends Viewer["role"]>(role: R): Promise<ViewerWith<R>> {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  if (viewer.role !== role) redirect(HOME[viewer.role]);
  return viewer as ViewerWith<R>;
}
