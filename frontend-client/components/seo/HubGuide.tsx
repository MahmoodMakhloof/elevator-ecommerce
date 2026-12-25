import { CategoryGuide } from "@/components/catalog/CategoryGuide";
import type { CategoryContent } from "@/content/categories/types";
import { fetchAllCategories } from "@/lib/catalog/server";

/**
 * The authored guide under a hub page's live content (/used, /technicians,
 * /fault-codes): the same shape, tests and look as the category guides, so the
 * page answers the question people searched for even before any data loads.
 */
export async function HubGuide({ content, url, title }: { content: CategoryContent; url: string; title: string }) {
  const categories = await fetchAllCategories().catch(() => []);
  const siblingNames = Object.fromEntries(categories.map((c) => [c.slug, c.nameAr || c.name]));
  return (
    <section aria-labelledby="hub-guide" className="border-t border-border">
      <div className="container mx-auto space-y-6 px-4 py-8 lg:py-12">
        <div className="mx-auto max-w-3xl space-y-3">
          <h2 id="hub-guide" className="text-2xl font-bold leading-snug md:text-3xl">
            {title}
          </h2>
          <p className="leading-relaxed text-muted-foreground">{content.leadAr}</p>
        </div>
        <CategoryGuide content={content} url={url} siblingNames={siblingNames} />
      </div>
    </section>
  );
}
