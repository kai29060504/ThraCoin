import { claimPdf, type ClaimCheck } from "@/lib/claim-pdf";
import { getStatement, listClaimable, refusalReasons, type Statement } from "@/lib/claims";
import { isRefunded } from "@/lib/chain";
import { getClaim, isSalePaid, syncClaims } from "@/lib/chain-claims";
import { getDb } from "@/lib/db";
import { getViewer } from "@/lib/viewer";

/**
 * A claim's PDF, for the ministry and for the store that made it. "preview" shows a store what
 * its next claim would contain. It is made from the app's records, so a store cannot change it.
 */
export async function GET(_request: Request, { params }: RouteContext<"/claims/[id]">) {
  const { id } = await params;
  const viewer = await getViewer();
  const notFound = () => new Response("Not found", { status: 404 });
  if (viewer?.role !== "admin" && viewer?.role !== "store") return notFound();
  const db = await getDb();

  let statement: Statement | null = null;
  if (id === "preview" && viewer.role === "store") {
    const { org } = viewer;
    await syncClaims(db);
    const sales = await listClaimable(db, org.id);
    if (sales.length > 0) {
      statement = {
        chainId: null,
        store: org.name,
        city: org.city,
        wallet: org.wallet,
        amount: sales.reduce((sum, sale) => sum + sale.total, 0),
        createdOn: new Date().toISOString().slice(0, 10),
        sales,
      };
    }
  } else if (/^[1-9]\d{0,8}$/.test(id)) {
    const storeId = viewer.role === "store" ? viewer.org.id : undefined;
    statement = await getStatement(db, Number(id), storeId);
  }
  if (!statement) return notFound();

  const { chainId, sales } = statement;
  const [claim, paid, reasons] = await Promise.all([
    chainId === null ? null : getClaim(chainId),
    Promise.all(
      sales.map(async ({ saleId }) => (await isSalePaid(saleId)) && !(await isRefunded(saleId))),
    ),
    refusalReasons(db),
  ]);
  const check: ClaimCheck = {
    status: claim === null ? "draft" : claim.paid ? "paid" : claim.refused ? "refused" : "waiting",
    reason: claim?.refused ? reasons.get(chainId!) : undefined,
    amount: claim?.amount ?? null,
    unpaidSales: sales.filter((_, i) => !paid[i]).map((sale) => sale.id),
  };
  return new Response(new Uint8Array(await claimPdf(statement, check)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="thracoin-claim-${chainId ?? "draft"}.pdf"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
