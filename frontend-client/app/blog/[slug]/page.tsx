import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n";
import { fetchBlogPostBySlug } from "@/lib/blog/api";
import { postTitle, postExcerpt, pick, fullImageUrl } from "@/lib/blog/localize";
import { BlogArticle } from "@/components/blog/BlogArticle";
import { BlogJsonLd } from "@/components/blog/BlogJsonLd";
import { articleExtra } from "@/components/blog/article-extras";
import { SITE_URL } from "@/lib/seo/site";

const SITE = SITE_URL;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const locale: Locale = 'ar';
  const post = await fetchBlogPostBySlug(decodeURIComponent(slug));
  if (!post) return {};

  const metaTitle = pick(locale, post.metaTitle, post.metaTitleAr) || postTitle(post, locale);
  const metaDescription =
    pick(locale, post.metaDescription, post.metaDescriptionAr) || postExcerpt(post, locale);
  const url = `${SITE}/blog/${encodeURIComponent(post.slug)}`;
  const image = fullImageUrl(post.coverImage, { absolute: true });

  return {
    // Seeded titles already end with «| مونترا»; the layout would add the brand again.
    title: metaTitle.includes("مونترا") ? { absolute: metaTitle } : metaTitle,
    description: metaDescription || undefined,
    alternates: { canonical: url },
    openGraph: {
      title: metaTitle,
      description: metaDescription || undefined,
      url,
      type: "article",
      siteName: "Montra",
      ...(image ? { images: [{ url: image }] } : {}),
      ...(post.publishedAt ? { publishedTime: post.publishedAt } : {}),
      ...(post.updatedAt ? { modifiedTime: post.updatedAt } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: metaTitle,
      description: metaDescription || undefined,
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const locale: Locale = 'ar';
  const t = translations[locale].blog;
  const post = await fetchBlogPostBySlug(decodeURIComponent(slug));
  if (!post) notFound();

  const dir = locale === "ar" ? "rtl" : "ltr";

  return (
    <>
      <BlogJsonLd post={post} locale={locale} />
      <div dir={dir} className="mx-auto max-w-3xl px-4 pt-6">
        <Link
          href="/blog"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className={`h-4 w-4 ${locale === "ar" ? "rotate-180" : ""}`} />
          {t.backToBlog}
        </Link>
      </div>
      <BlogArticle post={post} locale={locale} extra={articleExtra(post.slug)} />
    </>
  );
}
