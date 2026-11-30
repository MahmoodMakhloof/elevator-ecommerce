import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UsedSeller } from "@/components/used/UsedLists";
import { SITE_URL } from "@/lib/seo/site";
import { fetchSellerPage } from "@/lib/used/server";

/** Public seller page of the used market (badge, rating, listings; no contact data). */
export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const s = await fetchSellerPage(id);
  if (!s) return { title: "البائع غير موجود", robots: { index: false, follow: true } };
  return {
    title: `${s.seller.name} — بائع في سوق المستعمل | مونترا`,
    description: `إعلانات ${s.seller.name} في سوق المستعمل على مونترا: معدات وقطع مصاعد مستعملة.`,
    alternates: { canonical: `${SITE_URL}/used/seller/${id}` },
  };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await fetchSellerPage(id);
  if (!s) return notFound();
  return <UsedSeller userId={id} initial={s} />;
}
