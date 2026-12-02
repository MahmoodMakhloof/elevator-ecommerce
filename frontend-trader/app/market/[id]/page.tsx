import { redirect } from "next/navigation";

/** Short link used in WhatsApp messages: trader.montralift.com/market/<id>. */
export default async function MarketShortLink({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/dashboard/market/${encodeURIComponent(id)}`);
}
