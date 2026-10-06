import Link from "next/link";
import type { CategoryContent } from "@/content/categories/types";
import { JsonLd } from "@/components/seo/JsonLd";
import { guideBySlug } from "@/content/guides";
import { Card } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { ChevronDown } from "lucide-react";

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

  return (
    <article className="mx-auto max-w-3xl space-y-10 text-body leading-relaxed">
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
          <h2 className="text-h2 text-foreground">{s.headingAr}</h2>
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
            // Comparison tables keep their columns: on phones they scroll
            // sideways inside the table frame, never the page.
            <Table className="min-w-[32rem]">
              <THead>
                <tr>
                  {s.table.headers.map((h) => (
                    <TH key={h} className="px-3 font-semibold text-foreground">{h}</TH>
                  ))}
                </tr>
              </THead>
              <TBody>
                {s.table.rows.map((row, r) => (
                  <TR key={r}>
                    {row.map((cell, c) =>
                      c === 0 ? (
                        <TH key={c} scope="row" className="px-3">{cell}</TH>
                      ) : (
                        <TD key={c} className="px-3">{cell}</TD>
                      ),
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </section>
      ))}

      <section className="space-y-4">
        <h2 className="text-h2 text-foreground">أسئلة شائعة</h2>
        <Card className="divide-y divide-border">
          {content.faq.map((f) => (
            <details key={f.q} className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 p-4 font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                {f.q}
                <ChevronDown
                  aria-hidden
                  className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                />
              </summary>
              <p className="px-4 pb-4 text-foreground/90">{f.a}</p>
            </details>
          ))}
        </Card>
      </section>

      {(guides.length > 0 || siblings.length > 0) && (
        <nav aria-label="روابط ذات صلة" className="grid gap-6 border-t border-border pt-8 sm:grid-cols-2">
          {guides.length > 0 && (
            <div>
              <h2 className="mb-2 text-h3 text-foreground">أدلة الأعطال والصيانة</h2>
              <ul className="space-y-1">
                {guides.map((g) => (
                  <li key={g.slug}>
                    <Link href={`/guides/${encodeURIComponent(g.slug)}`} className="inline-flex min-h-11 items-center text-primary hover:underline">
                      {g.titleAr}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {siblings.length > 0 && (
            <div>
              <h2 className="mb-2 text-h3 text-foreground">أقسام قد تحتاجها</h2>
              <ul className="space-y-1">
                {siblings.map((slug) => (
                  <li key={slug}>
                    <Link href={`/categories/${encodeURIComponent(slug)}`} className="inline-flex min-h-11 items-center text-primary hover:underline">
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
