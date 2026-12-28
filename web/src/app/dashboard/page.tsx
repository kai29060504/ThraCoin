import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/ui";
import { getViewer, HOME } from "@/lib/viewer";

export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <OpenOwnPage />
    </Suspense>
  );
}

async function OpenOwnPage(): Promise<never> {
  const viewer = await getViewer();
  redirect(viewer ? HOME[viewer.role] : "/");
}
