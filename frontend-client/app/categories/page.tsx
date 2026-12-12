import type { Metadata } from "next";
import { fetchCategories } from "@/lib/catalog/server";
import { CategoriesClient } from "@/components/category/CategoriesClient";
import { CategoriesJsonLd } from "@/components/category/CategoriesJsonLd";
import { SITE_URL } from "@/lib/seo/site";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "فئات قطع غيار المصاعد",
  description:
    "تصفح كتالوج قطع غيار المصاعد والأسانسير في مصر حسب الفئة — محركات، أبواب، لوحات تحكم، كابلات وأكثر، بأسعار واضحة أو عروض أسعار من تجار موثّقين.",
  alternates: { canonical: `${SITE_URL}/categories` },
  openGraph: {
    type: "website",
    title: "فئات قطع غيار المصاعد — مونترا",
    description:
      "تصفح كتالوج قطع غيار المصاعد والأسانسير في مصر حسب الفئة بأسعار واضحة أو عروض أسعار من تجار موثّقين.",
    url: `${SITE_URL}/categories`,
  },
};

export default async function CategoriesPage() {
  const categories = await fetchCategories();

  return (
    <>
      {categories.length > 0 && <CategoriesJsonLd categories={categories} />}
      <CategoriesClient initialCategories={categories} />
    </>
  );
}
