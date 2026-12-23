import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { BadgeCheck, MapPin, Star } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { initialOf } from "@/lib/account/name";
import { SITE_URL, clampDescription } from "@/lib/seo/site";
import { fetchPublicTrader, type PublicTrader } from "@/lib/traders/server";

/**
 * Public trader profile (SEO): name, country, categories, rating and recent
 * public reviews. No phone, address or other contact data — customers reach
 * traders through the open market (/market), which records the contact.
 */
export const revalidate = 600;

function describe(t: PublicTrader): string {
  const cats = t.categories.map((c) => c.nameAr || c.name).slice(0, 4).join("، ");
  return clampDescription(
    t.descriptionAr ||
      t.description ||
      `${t.name} — تاجر قطع غيار مصاعد في ${t.country?.nameAr ?? t.countryCode}${cats ? ` · ${cats}` : ""} على سوق مونترا المفتوح.`,
  );
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const t = await fetchPublicTrader(decodeURIComponent(slug));
  if (!t) return { title: "التاجر غير موجود", robots: { index: false, follow: true } };
  const url = `${SITE_URL}/traders/${encodeURIComponent(t.slug)}`;
  const title = `${t.name} — قطع غيار مصاعد في ${t.country?.nameAr ?? t.countryCode}`;
  return {
    title,
    description: describe(t),
    alternates: { canonical: url },
    openGraph: { type: "profile", title, description: describe(t), url, ...(t.logo ? { images: [{ url: t.logo }] } : {}) },
  };
}

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex" aria-hidden>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`size-4 ${i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`} />
      ))}
    </span>
  );
}

export default async function TraderProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = await fetchPublicTrader(decodeURIComponent(slug));
  if (!t) return notFound();
  const url = `${SITE_URL}/traders/${encodeURIComponent(t.slug)}`;
  const countryName = t.country?.nameAr ?? t.countryCode;

  return (
    <div className="min-h-screen pb-16" dir="rtl">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Organization",
          name: t.name,
          url,
          ...(t.logo ? { logo: t.logo } : {}),
          description: describe(t),
          address: { "@type": "PostalAddress", addressCountry: t.countryCode },
          ...(t.ratingCount > 0
            ? { aggregateRating: { "@type": "AggregateRating", ratingValue: t.rating, reviewCount: t.ratingCount, bestRating: 5, worstRating: 1 } }
            : {}),
        }}
      />
      <BreadcrumbJsonLd
        trail={[
          { name: "الرئيسية", url: SITE_URL },
          { name: "السوق المفتوح", url: `${SITE_URL}/market` },
          { name: t.name, url },
        ]}
      />
      <div className="container mx-auto max-w-3xl px-3 pt-8 sm:px-5 lg:px-8">
        <header className="flex items-start gap-4">
          {t.logo ? (
            <Image unoptimized src={t.logo} alt={t.name} width={72} height={72} className="size-16 rounded-2xl border border-border object-cover" />
          ) : (
            <div className="grid size-16 place-items-center rounded-2xl bg-muted text-2xl font-bold text-muted-foreground" aria-hidden>
              {initialOf(t.name)}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              {t.name}
              {t.verified && <BadgeCheck className="size-6 text-primary" aria-label="تاجر موثّق" />}
              {t.isFoundingTrader && (
                <span className="rounded-md bg-signal-soft px-2 py-0.5 text-xs font-semibold text-signal-soft-foreground">تاجر مؤسس</span>
              )}
            </h1>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-4" aria-hidden />
              {countryName}
            </p>
            {t.ratingCount > 0 ? (
              <p className="mt-2 flex items-center gap-2 text-sm">
                <Stars value={t.rating} />
                <span className="font-semibold tabular-nums">{t.rating.toFixed(1)}</span>
                <span className="text-muted-foreground">({t.ratingCount} تقييم)</span>
              </p>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">لا توجد تقييمات بعد</p>
            )}
          </div>
        </header>

        {(t.descriptionAr || t.description) && (
          <p className="mt-6 whitespace-pre-line leading-8 text-foreground">{t.descriptionAr || t.description}</p>
        )}

        {t.categories.length > 0 && (
          <section className="mt-8">
            <h2 className="text-lg font-semibold">الأقسام</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {t.categories.map((c) => (
                <li key={c.id}>
                  <Link href={`/categories/${encodeURIComponent(c.slug)}`} className="rounded-full border border-border px-3 py-1 text-sm hover:bg-muted">
                    {c.nameAr || c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold">تحتاج قطعة؟</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            اطلب القطعة من السوق المفتوح وتصلك عروض من {t.name} وتجار آخرين في {countryName}، ثم تواصل مع من تختاره.
          </p>
          <Link href="/market" className="mt-4 inline-flex rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90">
            اطلب قطعة الآن
          </Link>
        </section>

        {t.reviews.length > 0 && (
          <section className="mt-8">
            <h2 className="text-lg font-semibold">آخر التقييمات</h2>
            <ul className="mt-3 space-y-3">
              {t.reviews.map((r, i) => (
                <li key={i} className="rounded-xl border border-border p-4">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <Stars value={r.rating} />
                    <time className="text-muted-foreground" dateTime={r.createdAt}>
                      {new Date(r.createdAt).toLocaleDateString("ar-EG-u-nu-latn", { year: "numeric", month: "long" })}
                    </time>
                  </div>
                  {r.comment && <p className="mt-2 whitespace-pre-line text-sm leading-7">{r.comment}</p>}
                  {r.author && <p className="mt-1 text-xs text-muted-foreground">— {r.author}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
