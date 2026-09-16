import { redirect } from "next/navigation";

/**
 * Legacy route kept for old notification links (/dashboard/sub-orders/:id).
 * The order detail now lives at /dashboard/orders/:id.
 */
export default async function LegacySubOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/dashboard/orders/${encodeURIComponent(id)}`);
}
