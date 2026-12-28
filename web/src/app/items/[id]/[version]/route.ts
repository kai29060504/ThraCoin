import { getDb } from "@/lib/db";
import { getProductImage } from "@/lib/shop";

/** An item's photo. The version in the address changes with every new photo. */
export async function GET(_request: Request, { params }: RouteContext<"/items/[id]/[version]">) {
  const { id } = await params;
  const image = /^\d{1,9}$/.test(id) ? await getProductImage(await getDb(), Number(id)) : null;
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
