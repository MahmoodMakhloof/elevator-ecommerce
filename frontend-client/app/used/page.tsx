import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FeatureScene } from "@/components/motion/FeatureScene";
import { HubGuide } from "@/components/seo/HubGuide";
import { UsedBrowse } from "@/components/used/UsedBrowse";
import { usedHub } from "@/content/pages/used-hub.data";
import { SITE_URL } from "@/lib/seo/site";
import { fetchLatestListings } from "@/lib/used/server";
import type { Listing } from "@/lib/used/types";

const CANONICAL = `${SITE_URL}/used`;

export const metadata: Metadata = {
  title: { absolute: usedHub.metaTitleAr },
  description: usedHub.metaDescriptionAr,
  alternates: { canonical: CANONICAL },
  openGraph: { type: "website", title: usedHub.metaTitleAr, description: usedHub.metaDescriptionAr, url: CANONICAL },
};

export const revalidate = 300;

/**
 * SEO (2026-12-25): the browser reads the filters from the URL, so it renders on
 * the client only and the page used to reach Google empty. The newest ads are now
 * the Suspense fallback (real links in the HTML), and the buying guide is under them.
 */
function LatestListings({ items }: { items: Listing[] }) {
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-4 md:space-y-6 md:py-8">
      <h1 className="m-0 text-2xl font-bold leading-[1.35]">سوق المستعمل</h1>
      <p className="text-muted-foreground">معدات وقطع مستعملة وفائض مخزون من البائعين مباشرة. مونترا ليست طرفًا في البيع.</p>
      {items.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((l) => (
            <li key={l.id}>
              <Link href={`/used/${l.id}`} className="block rounded-lg border border-border bg-card p-4 font-semibold leading-snug hover:bg-surface">
                {l.title}
                {l.country || l.region ? (
                  <span className="mt-1 block text-[13px] font-normal text-muted-foreground">
                    {[l.region?.nameAr, l.country?.nameAr].filter(Boolean).join("، ")}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export default async function UsedMarketPage() {
  const latest = await fetchLatestListings();
  return (
    <>
      <Suspense fallback={<LatestListings items={latest} />}>
        <UsedBrowse hero={<FeatureScene scene="used" className="max-md:hidden" />} />
      </Suspense>
      <HubGuide content={usedHub} url={CANONICAL} title="اسانسير مستعمل للبيع: ماذا تشتري وكيف تفحصه" />
    </>
  );
}
