import type { Metadata } from "next";
import { ChoiceIndex } from "@/components/category/ChoiceIndex";
import { PageContainer } from "@/components/layout/PageContainer";
import { fetchCategories, fetchShelves } from "@/lib/catalog/server";
import { CategoriesClient } from "@/components/category/CategoriesClient";
import { CategoriesJsonLd } from "@/components/category/CategoriesJsonLd";
import { SITE_URL } from "@/lib/seo/site";

export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: "أقسام قطع غيار المصاعد: ماكينات وأبواب وكنترول | مونترا" },
  description:
    "كل أقسام قطع غيار المصاعد والأسانسير بأسمائها المتداولة: ماكينات، أبواب، كوالين، كروت كنترول، فوتوسيل، كابلات وأكثر، مع دليل شراء لكل قسم وعروض أسعار من التجار.",
  alternates: { canonical: `${SITE_URL}/categories` },
  openGraph: {
    type: "website",
    title: "أقسام قطع غيار المصاعد: ماكينات وأبواب وكنترول",
    description:
      "كل أقسام قطع غيار المصاعد والأسانسير بأسمائها المتداولة، مع دليل شراء لكل قسم وعروض أسعار من التجار.",
    url: `${SITE_URL}/categories`,
  },
};

export default async function CategoriesPage() {
  const [categories, shelves] = await Promise.all([fetchCategories(), fetchShelves()]);

  return (
    <>
      {categories.length > 0 && <CategoriesJsonLd categories={categories} />}
      <CategoriesClient initialCategories={categories} />
      <PageContainer>
        <ChoiceIndex shelves={shelves} categories={categories} />
      </PageContainer>
    </>
  );
}
