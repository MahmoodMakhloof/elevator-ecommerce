import type { Metadata } from "next";
import Link from "next/link";
import { Newspaper } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n";
import { fetchBlogPosts, fetchBlogCategories } from "@/lib/blog/api";
import { categoryName } from "@/lib/blog/localize";
import { BlogCard } from "@/components/blog/BlogCard";
import { EmptyState } from "@/components/ui/empty-state";
import { SITE_URL } from "@/lib/seo/site";

const SITE = SITE_URL;
// Every article within one click of the hub: 30 of them today, two pages from the 31st.
const PAGE_SIZE = 30;
const META_TITLE = "مقالات المصاعد: أسعار وأنواع وأعطال وصيانة | مونترا";
const META_DESCRIPTION =
  "مقالات عملية عن المصاعد في مصر: أسعار الأسانسيرات وتكلفة التركيب، وأنواع قطع الغيار، والأعطال وحلولها، ومقاسات البئر، وعقود الصيانة، والتراخيص.";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ categorySlug?: string; page?: string }>;
}): Promise<Metadata> {
  const { categorySlug, page } = await searchParams;
  const n = Math.max(1, Number(page) || 1);
  // A numbered page lists different articles, so it is its own canonical; a
  // category filter is a view of the same list.
  const canonical = n > 1 && !categorySlug ? `${SITE}/blog?page=${n}` : `${SITE}/blog`;
  const title = n > 1 ? `${META_TITLE} — صفحة ${n}` : META_TITLE;
  return {
    title: { absolute: title },
    description: META_DESCRIPTION,
    alternates: { canonical },
    openGraph: { title, description: META_DESCRIPTION, url: canonical, type: "website", siteName: "مونترا" },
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
  const dir = locale === "ar" ? "rtl" : "ltr";

  const [list, categories] = await Promise.all([
    fetchBlogPosts({ categorySlug, page, limit: PAGE_SIZE }),
    fetchBlogCategories(),
  ]);

  let featured = null;
  if (page === 1 && !categorySlug) {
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

  return (
    <main dir={dir} className="mx-auto max-w-6xl px-4 py-7">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">{t.hubTitle}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.hubSubtitle}</p>
      </header>

      {/* Category filter */}
      {categories.length > 0 && (
        <nav className="mb-8 flex flex-wrap gap-2">
          <Link
            href="/blog"
            className={`rounded-md border px-4 py-1.5 text-sm transition-colors ${
              !categorySlug
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:border-primary hover:text-primary"
            }`}
          >
            {t.all}
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/blog?categorySlug=${encodeURIComponent(c.slug)}`}
              className={`rounded-md border px-4 py-1.5 text-sm transition-colors ${
                categorySlug === c.slug
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-primary hover:text-primary"
              }`}
            >
              {categoryName(c, locale)}
            </Link>
          ))}
        </nav>
      )}

      {list.items.length === 0 ? (
        <EmptyState
          icon={<Newspaper />}
          title={t.empty}
          description={
            locale === "ar"
              ? "تابعنا قريباً — نجهّز مقالات وأدلة عملية عن قطع غيار المصاعد وصيانتها."
              : "Check back soon — we're preparing practical articles and guides on elevator parts and maintenance."
          }
        />
      ) : (
        <>
          {featured && (
            <div className="mb-8">
              <BlogCard post={featured} locale={locale} featured />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {gridPosts.map((post) => (
              <BlogCard key={post.id} post={post} locale={locale} />
            ))}
          </div>

          {/* Pagination */}
          {list.pages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-4">
              {page > 1 ? (
                <Link href={pageHref(page - 1)} className="rounded-lg border border-border px-4 py-2 text-sm hover:border-primary">
                  {t.previous}
                </Link>
              ) : (
                <span className="rounded-lg border border-border px-4 py-2 text-sm opacity-40">{t.previous}</span>
              )}
              <span className="text-sm text-muted-foreground">{page} / {list.pages}</span>
              {page < list.pages ? (
                <Link href={pageHref(page + 1)} className="rounded-lg border border-border px-4 py-2 text-sm hover:border-primary">
                  {t.next}
                </Link>
              ) : (
                <span className="rounded-lg border border-border px-4 py-2 text-sm opacity-40">{t.next}</span>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
