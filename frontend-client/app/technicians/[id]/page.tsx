import type { Metadata } from "next";
import { fetchPublicProvider } from "../_lib/server";
import { ProviderProfileClient } from "./ProviderProfileClient";
import { SITE_URL } from "@/lib/seo/site";

const SITE = SITE_URL;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const p = await fetchPublicProvider(id);
  if (!p) return { title: "ملف مقدّم خدمة المصاعد — مونترا" };
  const services = p.categories.map((c) => c.nameAr).slice(0, 4).join("، ");
  const kind = p.kind === "COMPANY" ? "شركة مصاعد" : "فني مصاعد";
  const title = `${p.displayName} — ${kind} موثّق في ${p.country.nameAr} | مونترا`;
  const description = `${services}${p.ratingCount ? ` · تقييم ${p.rating.toFixed(1)} من ${p.ratingCount}` : ""}. اطلب عرضًا من ${p.displayName} عبر مونترا.`;
  return {
    title,
    description,
    alternates: { canonical: `${SITE}/technicians/${p.id}` },
    openGraph: { title, description, ...(p.logo ? { images: [p.logo] } : {}) },
  };
}

export default function ProviderProfilePage() {
  return <ProviderProfileClient />;
}
