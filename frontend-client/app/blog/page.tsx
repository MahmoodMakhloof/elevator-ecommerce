import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { Newspaper } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n";
import { fetchBlogPosts, fetchBlogCategories } from "@/lib/blog/api";
import { categoryName } from "@/lib/blog/localize";
import { BlogCard } from "@/components/blog/BlogCard";
import { EmptyState } from "@/components/ui/empty-state";

const SITE = "https://montralift.com";
const PAGE_SIZE = 9;

async function getLocale(): Promise<Locale> {
  const c = await cookies();
  return c.get("preferred-locale")?.value === "en" ? "en" : "ar";
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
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
  const locale = await getLocale();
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
    <main dir={dir} className="mx-auto max-w-6xl px-4 py-10">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">{t.hubTitle}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.hubSubtitle}</p>
      </header>

      {/* Category filter */}
      {categories.length > 0 && (
        <nav className="mb-8 flex flex-wrap gap-2">
          <Link
            href="/blog"
            className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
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
              className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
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
              ? "تابعنا قريباً — بنجهّز مقالات وأدلة عملية عن قطع غيار المصاعد وصيانتها."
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

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {gridPosts.map((post) => (
              <BlogCard key={post.id} post={post} locale={locale} />
            ))}
          </div>

          {/* Pagination */}
          {list.pages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-4">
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
