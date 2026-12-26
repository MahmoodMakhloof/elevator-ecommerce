import Link from "next/link";
import type { CategoryContent } from "@/content/categories/types";
import { partCard } from "@/components/guides/guide-data";
import { JsonLd } from "@/components/seo/JsonLd";
import { guideBySlug } from "@/content/guides";
import { relatedArticles } from "@/content/related-articles";
import { cn } from "@/lib/utils";

/**
 * The authored buying guide under a category's product grid: sections,
 * comparison tables, FAQ and links into the maintenance guides and sibling
 * categories. Server-rendered so all of it is in the crawled HTML.
 *
 * FAQPage structured data no longer earns a rich result for commercial sites,
 * but it states the question/answer pairs explicitly for search and AI answer
 * engines, which quote exactly this kind of content.
 */
export function CategoryGuide({
  content,
  url,
  siblingNames,
}: {
  content: CategoryContent;
  url: string;
  /** slug -> display name, for the related-category links. */
  siblingNames: Record<string, string>;
}) {
  const guides = content.relatedGuides
    .map((slug) => guideBySlug(slug))
    .filter((g): g is NonNullable<typeof g> => Boolean(g));
  const siblings = content.relatedCategories.filter((s) => siblingNames[s]);
  const articles = relatedArticles(content.slug);

  return (
    <article className="mx-auto max-w-3xl space-y-4 leading-relaxed">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          "@id": `${url}#faq`,
          inLanguage: "ar",
          mainEntity: content.faq.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }}
      />

      {content.sections.map((s) => (
        <section key={s.headingAr} className="space-y-3">
          <h2 className="text-xl font-bold md:text-2xl">{s.headingAr}</h2>
          {s.paragraphs.map((p, i) => (
            <p key={i} className="text-foreground/90">{p}</p>
          ))}
          {s.bullets && (
            <ul className="list-disc space-y-1.5 ps-6 text-foreground/90">
              {s.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          )}
          {s.table && (
            <div className="overflow-x-auto rounded-lg border">
              {/* Up to three columns fit a phone; wider tables scroll sideways. */}
              <table className={cn("w-full text-sm", s.table.headers.length > 3 && "min-w-[32rem]")}>
                <thead className="bg-muted/50">
                  <tr>
                    {s.table.headers.map((h) => (
                      <th key={h} scope="col" className="px-2 py-2 text-start font-semibold md:px-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.table.rows.map((row, r) => (
                    <tr key={r} className="border-t">
                      {row.map((cell, c) =>
                        c === 0 ? (
                          <th key={c} scope="row" className="px-2 py-2 text-start align-top font-medium md:px-3">{cell}</th>
                        ) : (
                          <td key={c} className="px-2 py-2 align-top md:px-3">{cell}</td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}

      <section className="space-y-4">
        <h2 className="text-xl font-bold md:text-2xl">أسئلة شائعة</h2>
        <div className="divide-y rounded-lg border">
          {content.faq.map((f) => (
            <details key={f.q} className="group p-4">
              <summary className="cursor-pointer list-none font-semibold marker:hidden">
                {f.q}
              </summary>
              <p className="mt-2 text-foreground/90">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {(guides.length > 0 || siblings.length > 0 || articles.length > 0) && (
        <nav aria-label="روابط ذات صلة" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {articles.length > 0 && (
            <div>
              <h2 className="mb-2 text-base font-bold">مقالات تساعدك</h2>
              <ul className="space-y-1.5">
                {articles.map((a) => (
                  <li key={a.href}>
                    <Link href={a.href} className="text-primary hover:underline">
                      {a.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {guides.length > 0 && (
            <div>
              <h2 className="mb-2 text-base font-bold">افهم القطعة قبل أن تشتريها</h2>
              <ul className="space-y-2">
                {guides.map((g) => {
                  const thumb = partCard(g.slug)?.thumb;
                  return (
                    <li key={g.slug}>
                      <Link href={`/guides/${encodeURIComponent(g.slug)}`} className="flex min-h-11 items-center gap-3 text-primary hover:underline">
                        {/* Small fixed files of the guide's own build. */}
                        {thumb && <img src={thumb} alt="" width={64} height={48} loading="lazy" className="h-12 w-16 shrink-0 rounded-md bg-photo object-contain" />}
                        <span>{g.titleAr}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {siblings.length > 0 && (
            <div>
              <h2 className="mb-2 text-base font-bold">أقسام قد تحتاجها</h2>
              <ul className="space-y-1.5">
                {siblings.map((slug) => (
                  <li key={slug}>
                    <Link href={`/categories/${encodeURIComponent(slug)}`} className="text-primary hover:underline">
                      {siblingNames[slug]}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </nav>
      )}
    </article>
  );
}
