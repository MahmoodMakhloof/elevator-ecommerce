import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n";
import { fetchBlogPostBySlug, fetchBlogPosts } from "@/lib/blog/api";
import { postTitle, postExcerpt, pick, fullImageUrl } from "@/lib/blog/localize";
import { BlogArticle } from "@/components/blog/BlogArticle";
import { BlogCard } from "@/components/blog/BlogCard";
import { BlogJsonLd } from "@/components/blog/BlogJsonLd";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { Button } from "@/components/ui/button";
import { AR_CONTENT } from "@/lib/i18n/content-dir";

const SITE = "https://montralift.com";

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
    title: metaTitle,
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

  // Related reading: same category first, newest posts otherwise. A failed
  // fetch just hides the band; it never breaks the article.
  // Both requests run in parallel (one extra round-trip at most).
  const [sameCategory, latest] = await Promise.all([
    post.category?.slug
      ? fetchBlogPosts({ categorySlug: post.category.slug, limit: 4 })
      : Promise.resolve(null),
    fetchBlogPosts({ limit: 4 }),
  ]);
  const seen = new Set([post.id]);
  const related = [...(sameCategory?.items ?? []), ...latest.items]
    .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
    .slice(0, 3);

  return (
    <>
      <BlogJsonLd post={post} locale={locale} />
      <div className="container px-4 pt-4 sm:px-6 md:pt-6 lg:px-8">
        <div className="mx-auto max-w-[68ch]">
          <Link
            href="/blog"
            className="-ms-2 inline-flex min-h-11 items-center gap-2 rounded px-2 text-small text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {t.backToBlog}
          </Link>
        </div>
      </div>
      <BlogArticle post={post} locale={locale} />
      {related.length > 0 && (
        <Section tone="surface">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeader title={locale === "ar" ? "اقرأ كمان" : "Keep reading"} />
            <Button asChild variant="outline" size="touch" className="self-start sm:self-auto">
              <Link href="/blog">
                {locale === "ar" ? "كل المقالات" : "All articles"}
                <ArrowLeft className="ltr:rotate-180" aria-hidden />
              </Link>
            </Button>
          </div>
          <ul {...AR_CONTENT} className="mt-6 grid gap-4 sm:grid-cols-2 md:mt-8 md:gap-6 lg:grid-cols-3">
            {related.map((p) => (
              <li key={p.id}>
                <BlogCard post={p} locale={locale} />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
