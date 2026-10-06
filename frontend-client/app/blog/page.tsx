import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Newspaper } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n";
import { fetchBlogPosts, fetchBlogPostsOrNull, fetchBlogCategories } from "@/lib/blog/api";
import { categoryName } from "@/lib/blog/localize";
import { BlogCard } from "@/components/blog/BlogCard";
import { BlogLoadError } from "@/components/blog/BlogLoadError";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AR_CONTENT } from "@/lib/i18n/content-dir";

const SITE = "https://montralift.com";
const PAGE_SIZE = 9;

export async function generateMetadata(): Promise<Metadata> {
  const locale: Locale = 'ar';
  const t = translations[locale].blog;
  return {
    title: `${t.hubTitle} | Montra`,
    description: t.hubSubtitle,
    alternates: { canonical: `${SITE}/blog` },
    openGraph: {
      title: `${t.hubTitle} | Montra`,
      description: t.hubSubtitle,
      url: `${SITE}/blog`,
      type: "website",
      siteName: "Montra",
    },
  };
}

export default async function BlogHubPage({
  searchParams,
}: {
  searchParams: Promise<{ categorySlug?: string; page?: string }>;
}) {
  const { categorySlug, page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);
  const locale: Locale = 'ar';
  const t = translations[locale].blog;

  const [listOrNull, categories] = await Promise.all([
    fetchBlogPostsOrNull({ categorySlug, page, limit: PAGE_SIZE }),
    fetchBlogCategories(),
  ]);
  const list = listOrNull ?? { items: [], total: 0, page: 1, limit: PAGE_SIZE, pages: 0 };

  let featured = null;
  if (listOrNull && page === 1 && !categorySlug) {
    const f = await fetchBlogPosts({ featured: true, limit: 1 });
    featured = f.items[0] ?? null;
  }
  const gridPosts = featured ? list.items.filter((p) => p.id !== featured!.id) : list.items;

  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    if (categorySlug) q.set("categorySlug", categorySlug);
    if (p > 1) q.set("page", String(p));
    const qs = q.toString();
    return `/blog${qs ? `?${qs}` : ""}`;
  };

  const chip = (active: boolean) =>
    cn(
      "inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-4 text-small font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "border-border bg-card text-foreground hover:border-primary/40 hover:text-primary",
    );

  return (
    <>
      <PageHero
        variant="compact"
        eyebrow={locale === "ar" ? "مقالات مونترا" : "Montra articles"}
        title={t.hubTitle}
        description={t.hubSubtitle}
      />

      <Section className="pt-6 md:pt-10">
        {/* Category filter: one swipeable row on phones, wraps from sm up */}
        {categories.length > 0 && (
          <nav
            {...AR_CONTENT}
            aria-label={locale === "ar" ? "تصنيفات المقالات" : "Article categories"}
            className="-mx-4 mb-8 sm:mx-0"
          >
            <ul className="flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:px-0">
              <li className="shrink-0 snap-start">
                <Link href="/blog" aria-current={!categorySlug ? "page" : undefined} className={chip(!categorySlug)}>
                  {t.all}
                </Link>
              </li>
              {categories.map((c) => (
                <li key={c.id} className="shrink-0 snap-start">
                  <Link
                    href={`/blog?categorySlug=${encodeURIComponent(c.slug)}`}
                    aria-current={categorySlug === c.slug ? "page" : undefined}
                    className={chip(categorySlug === c.slug)}
                  >
                    {categoryName(c, locale)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {!listOrNull ? (
          <BlogLoadError />
        ) : list.items.length === 0 ? (
          <EmptyState
            icon={<Newspaper />}
            title={t.empty}
            description={
              locale === "ar"
                ? "تابعنا قريباً — بنجهّز مقالات وأدلة عملية عن قطع غيار المصاعد وصيانتها."
                : "Check back soon — we're preparing practical articles and guides on elevator parts and maintenance."
            }
            action={
              categorySlug ? (
                <Button asChild variant="outline" size="touch">
                  <Link href="/blog">{locale === "ar" ? "كل المقالات" : "All articles"}</Link>
                </Button>
              ) : (
                <Button asChild variant="outline" size="touch">
                  <Link href="/guides">{locale === "ar" ? "تصفّح دليل الصيانة" : "Browse the maintenance guide"}</Link>
                </Button>
              )
            }
          />
        ) : (
          <>
            {featured && (
              <div {...AR_CONTENT} className="mb-6 md:mb-8">
                <BlogCard post={featured} locale={locale} featured />
              </div>
            )}

            <ul {...AR_CONTENT} className="grid gap-4 sm:grid-cols-2 md:gap-6 lg:grid-cols-3">
              {gridPosts.map((post) => (
                <li key={post.id}>
                  <BlogCard post={post} locale={locale} />
                </li>
              ))}
            </ul>

            {/* Pagination */}
            {list.pages > 1 && (
              <nav
                aria-label={locale === "ar" ? "صفحات المقالات" : "Article pages"}
                className="mt-10 flex items-center justify-center gap-3"
              >
                {page > 1 ? (
                  <Button asChild variant="outline" size="touch">
                    <Link href={pageHref(page - 1)} rel="prev">
                      <ArrowLeft className="rtl:rotate-180" aria-hidden />
                      {t.previous}
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="touch" disabled>
                    <ArrowLeft className="rtl:rotate-180" aria-hidden />
                    {t.previous}
                  </Button>
                )}
                <span className="min-w-14 text-center text-small text-muted-foreground">
                  {page} / {list.pages}
                </span>
                {page < list.pages ? (
                  <Button asChild variant="outline" size="touch">
                    <Link href={pageHref(page + 1)} rel="next">
                      {t.next}
                      <ArrowLeft className="ltr:rotate-180" aria-hidden />
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="touch" disabled>
                    {t.next}
                    <ArrowLeft className="ltr:rotate-180" aria-hidden />
                  </Button>
                )}
              </nav>
            )}
          </>
        )}
      </Section>
    </>
  );
}
