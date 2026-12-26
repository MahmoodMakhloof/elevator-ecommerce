import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { CatalogBrowser } from "@/components/catalog/CatalogBrowser";
import { CatalogJsonLd } from "@/components/catalog/CatalogJsonLd";
import { PartGuideCard } from "@/components/guides/PartGuideCard";
import { ModelsTable } from "@/components/category/ModelsTable";
import { ShelfChoices } from "@/components/category/ShelfChoices";
import { PageContainer } from "@/components/layout/PageContainer";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { JsonLd } from "@/components/seo/JsonLd";
import { Button } from "@/components/ui/button";
import { MOVED_CATEGORIES } from "@/content/categories/moved";
import {
  choiceDescription,
  choiceHeading,
  choiceLead,
  choicePath,
  choicePhrase,
  choiceQuestions,
  choiceTitle,
  columnsOf,
  countOf,
  goesWith,
  makersOf,
  modelsOf,
  type Shelf,
} from "@/lib/catalog/choices";
import { fetchAllCategories, fetchCatalogPage, fetchShelf, fetchShelves } from "@/lib/catalog/server";
import { shelfPicture } from "@/lib/media/shelf-picture";
import { publicImageUrl } from "@/lib/media/trimmed";
import { SITE_URL, brandPath, categoryPath } from "@/lib/seo/site";

/**
 * One choice of a shelf: «ماكينة أسانسير إيطالي», «كونتاكتور 50 أمبير», «واير أسانسير 11 مم». People search by maker, origin
 * and size, and a shelf of 147 machines answers none of them. The page exists only while the catalogue has enough products
 * for it, lists them all, compares them by their own data, and answers what is asked about that size or origin.
 */
export const revalidate = 300;

/** Rendered on first request, then cached: see the shelf's own page. */
export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ slug: string; choice: string }>;

async function resolve(params: Params) {
  const { slug, choice } = await params;
  const shelf = await fetchShelf(decodeURIComponent(slug));
  return { shelf, choice: shelf?.facets.find((f) => f.slug === decodeURIComponent(choice)), slug: decodeURIComponent(slug) };
}

const canonicalFor = (shelf: Shelf, choice: string) => `${SITE_URL}/categories/${encodeURIComponent(shelf.shelf.slug)}/${encodeURIComponent(choice)}`;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { shelf, choice } = await resolve(params);
  if (!shelf || !choice || choice.brandPage) return {};
  const canonical = canonicalFor(shelf, choice.slug);
  const title = choiceTitle(shelf, choice);
  const description = choiceDescription(shelf, choice);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: { type: "website", title, description, url: canonical, ...(shelf.shelf.image ? { images: [{ url: publicImageUrl(shelf.shelf.image, SITE_URL) }] } : {}) },
  };
}

export default async function ChoicePage({ params }: { params: Params }) {
  const { shelf, choice, slug } = await resolve(params);
  if (!shelf) {
    const moved = MOVED_CATEGORIES[slug];
    if (moved) permanentRedirect(`/categories/${moved}`);
    notFound();
  }
  // Fewer products than a page needs, for now: the shelf still has them.
  if (!choice) redirect(categoryPath(shelf.shelf));
  if (choice.brandPage) permanentRedirect(brandPath(choice));

  const [{ items }, all, categories] = await Promise.all([
    // As many as the server prices at once; it puts what can be bought first, so the announced prices are among them.
    fetchCatalogPage({ categoryId: shelf.shelf.id, choice: choice.slug, limit: 50 }),
    fetchShelves(),
    fetchAllCategories(),
  ]);
  const models = modelsOf(shelf, choice);
  const phrase = choicePhrase(shelf.shelf, choice);
  const canonical = canonicalFor(shelf, choice.slug);
  const lead = choiceLead(shelf, choice);
  const shelfName = shelf.shelf.nameAr || shelf.shelf.name;
  const parent = categories.find((c) => c.slug === shelf.shelf.slug)?.parent;
  const names = Object.fromEntries(categories.map((c) => [c.slug ?? "", c.nameAr || c.name]));
  const prices = Object.fromEntries(items.filter((i) => (i.finalPrice ?? 0) > 0).map((i) => [i.id, i.finalPrice]));
  const announced = Object.values(prices);
  const questions = choiceQuestions(shelf, choice, { min: announced.length ? Math.min(...announced) : null, max: announced.length ? Math.max(...announced) : null, priced: announced.length });
  const together = goesWith(shelf, choice, all, names);
  const makers = choice.kind === "brand" ? [] : makersOf(models);
  const picture = shelfPicture(shelf.shelf.image, "full");
  const brand = choice.kind === "brand" ? models[0]?.brand : null;

  const trail = [
    { name: "الرئيسية", url: SITE_URL },
    { name: "الفئات", url: `${SITE_URL}/categories` },
    ...(parent ? [{ name: parent.nameAr || parent.name, url: `${SITE_URL}${categoryPath(parent)}` }] : []),
    { name: shelfName, url: `${SITE_URL}${categoryPath(shelf.shelf)}` },
    { name: phrase, url: canonical },
  ];

  return (
    <PageContainer>
      <CatalogJsonLd items={models.map((m) => ({ id: m.id, slug: m.slug ?? undefined, name: m.name, nameAr: m.nameAr ?? undefined }))} url={canonical} name={phrase} description={lead} />
      <BreadcrumbJsonLd trail={trail} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          "@id": `${canonical}#faq`,
          inLanguage: "ar",
          mainEntity: questions.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
        }}
      />

      <nav aria-label="مسار التصفح" className="mb-2 text-xs text-muted-foreground md:mb-4 md:text-sm">
        {trail.slice(0, -1).map((t) => (
          <span key={t.url}>
            <Link href={t.url.replace(SITE_URL, "") || "/"} className="inline-block py-1 hover:underline">
              {t.name}
            </Link>
            <span className="mx-1.5 md:mx-2">/</span>
          </span>
        ))}
        <span className="text-foreground">{choice.ar}</span>
      </nav>

      <header className="mb-4 flex items-center gap-4 md:mb-6 md:gap-8">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight md:text-4xl">{choiceHeading(shelf.shelf, choice)}</h1>
          <p className="mt-1.5 line-clamp-3 max-w-3xl text-sm leading-6 text-muted-foreground md:mt-3 md:line-clamp-none md:text-base md:leading-7">{lead}</p>
        </div>
        {picture && (

          <img src={picture} alt={phrase} width={160} height={160} fetchPriority="high" className="size-24 shrink-0 rounded-lg border border-border bg-photo object-contain md:size-40" />
        )}
      </header>

      <ShelfChoices shelf={shelf.shelf.slug} choices={shelf.facets} current={choice} className="mb-5 md:mb-8" />

      <CatalogBrowser lockedCategoryId={shelf.shelf.id} lockedChoice={choice.slug} initialItems={items.slice(0, 24)} initialTotal={models.length} />

      <section aria-labelledby="compare" className="mt-10 rounded-xl border bg-card p-5 md:p-6">
        <h2 id="compare" className="text-xl font-bold md:text-2xl">
          قارن {countOf(shelf.shelf.slug, models.length, choice.slug)}: {phrase}
        </h2>
        <p className="mb-3 mt-1 text-sm text-muted-foreground">من بيانات الكتالوج الآن. اضغط الاسم لترى المواصفات وتطلب السعر.</p>
        <ModelsTable models={models} columns={columnsOf(shelf, models, choice.kind)} prices={prices} caption={`موديلات ${phrase}`} />
        <div className="mt-4 flex flex-col items-start gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-6 text-muted-foreground">لم تجد الموديل، أو تريد أكثر من سعر؟ طلب واحد يصل إلى التجار وتقارن عروضهم.</p>
          <Button asChild variant="electric" size="lg" className="w-full shrink-0 sm:w-auto">
            <Link href={`/market?title=${encodeURIComponent(phrase)}`} rel="nofollow">اطلب عرض سعر</Link>
          </Button>
        </div>
      </section>

      <div className="mx-auto mt-12 max-w-3xl space-y-8">
        <section aria-labelledby="questions" className="space-y-4">
          <h2 id="questions" className="text-xl font-bold md:text-2xl">
            أسئلة قبل شراء {phrase}
          </h2>
          {questions.map((f) => (
            <div key={f.q}>
              <h3 className="font-semibold">{f.q}</h3>
              <p className="mt-1 leading-8 text-foreground/90">{f.a}</p>
            </div>
          ))}
        </section>

        <PartGuideCard name={phrase} shelf={shelf.shelf.slug} />

        <nav aria-label="روابط ذات صلة" className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <h2 className="mb-2 text-base font-bold">من القسم نفسه</h2>
            <ul className="space-y-1">
              <li>
                <Link href={categoryPath(shelf.shelf)} className="inline-flex min-h-11 items-center text-primary hover:underline sm:min-h-9">
                  دليل اختيار {shelfName} وكل الموديلات
                </Link>
              </li>
              {(brand ? [{ slug: brand.slug, name: brand.nameAr || brand.name, count: 0 }] : makers.slice(0, 5)).map((m) => {
                const here = shelf.facets.find((f) => f.kind === "brand" && f.slug === m.slug);
                // The maker's own page from its shelf page; its shelf page from any other choice.
                const href = brand || !here ? brandPath(m) : choicePath(shelf.shelf.slug, here);
                return (
                  <li key={m.slug}>
                    <Link href={href} className="inline-flex min-h-11 items-center text-primary hover:underline sm:min-h-9">
                      {brand || !here ? `كل منتجات ${m.name}` : choicePhrase(shelf.shelf, here)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          {together.length > 0 && (
            <div>
              <h2 className="mb-2 text-base font-bold">تُطلب معها غالبًا</h2>
              <ul className="space-y-1">
                {together.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="inline-flex min-h-11 items-center text-primary hover:underline sm:min-h-9">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </nav>
      </div>
    </PageContainer>
  );
}
