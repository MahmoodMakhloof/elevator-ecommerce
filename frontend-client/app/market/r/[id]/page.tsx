import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Package, Tag, MapPin } from "lucide-react";
import { fetchRequestTeaser } from "@/lib/traders/server";
import { arOffers } from "@/lib/i18n/plural";

/**
 * Share link of an open-market request («شارك الطلب» in the customer app).
 * Anyone may open it, so it shows only a teaser (backend
 * growth/public-request.view.ts): reference, category, delivery country,
 * offer count. The owner signs in to see the request and its offers; traders
 * open it in their dashboard; everyone else is invited to post their own.
 * Not indexed: it is a personal share, not a landing page.
 */
export const revalidate = 60;

export const metadata: Metadata = {
  title: "طلب قطعة على سوق مونترا المفتوح",
  description: "قارن عروض التجار على قطع غيار المصاعد واطلب قطعتك مجانًا.",
  robots: { index: false, follow: true },
};

const TRADER_WEB = (process.env.NEXT_PUBLIC_TRADER_URL || "https://trader.montralift.com").replace(/\/+$/, "");

const STATUS_AR: Record<string, string> = {
  OPEN: "يستقبل العروض",
  CLOSED: "مغلق",
  EXPIRED: "منتهي",
  CANCELLED: "ملغى",
};

export default async function SharedRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await fetchRequestTeaser(id);
  if (!r) return notFound();
  const category = r.category ? r.category.nameAr || r.category.name : "قطعة مصعد";

  return (
    <div className="container mx-auto max-w-xl px-3 py-10 sm:px-5" dir="rtl">
      <div className="rounded-2xl border border-border bg-card p-6">
        <p className="text-sm text-muted-foreground">طلب {r.reference}</p>
        <h1 className="mt-1 text-2xl font-bold">طلب قطعة: {category}</h1>
        <ul className="mt-4 space-y-2 text-sm">
          {r.country && (
            <li className="flex items-center gap-2">
              <MapPin className="size-4 text-muted-foreground" aria-hidden />
              التوصيل إلى {r.country.nameAr}
            </li>
          )}
          <li className="flex items-center gap-2">
            <Tag className="size-4 text-muted-foreground" aria-hidden />
            {r.offersCount > 0 ? `${arOffers(r.offersCount)} حتى الآن` : "لا توجد عروض بعد"}
          </li>
          <li className="flex items-center gap-2">
            <Package className="size-4 text-muted-foreground" aria-hidden />
            {STATUS_AR[r.status] ?? ""}
          </li>
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">تفاصيل الطلب يراها صاحبه والتجار المختصون فقط.</p>
        <div className="mt-6 flex flex-col gap-3">
          <Link
            href={`/market/requests/${r.id}`}
            className="inline-flex justify-center rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            صاحب الطلب؟ افتح العروض
          </Link>
          <a
            href={`${TRADER_WEB}/market/${r.id}`}
            className="inline-flex justify-center rounded-lg border border-border px-4 py-2.5 font-semibold hover:bg-muted"
          >
            تاجر؟ أرسل عرضك
          </a>
          <Link href="/market" className="inline-flex justify-center rounded-lg px-4 py-2.5 text-sm font-semibold text-primary hover:underline">
            تحتاج قطعة أنت أيضًا؟ اطلبها مجانًا
          </Link>
        </div>
      </div>
    </div>
  );
}
