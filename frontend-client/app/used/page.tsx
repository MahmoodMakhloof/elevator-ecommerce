import type { Metadata } from "next";
import { UsedBrowse } from "@/components/used/UsedBrowse";
import { SITE_URL } from "@/lib/seo/site";
import { Suspense } from "react";
import { FeatureScene } from "@/components/motion/FeatureScene";

export const metadata: Metadata = {
  title: "سوق المستعمل — معدات وقطع مصاعد مستعملة وفائض مخزون | مونترا",
  description: "اشترِ وبِع معدات وقطع مصاعد مستعملة وفائض مخزون التجار مباشرة من البائعين: ماكينات، كنترول، أبواب، كبائن، سكك وحبال، في مصر والدول العربية.",
  alternates: { canonical: `${SITE_URL}/used` },
};

export default function UsedMarketPage() {
  return (
    <Suspense>
      <UsedBrowse hero={<FeatureScene scene="used" className="max-md:hidden" />} />
    </Suspense>
  );
}
