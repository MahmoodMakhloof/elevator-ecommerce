import type { Metadata } from "next";
import Link from "next/link";
import { FaultEmpty, FaultLearnMore, FaultSearchForm, FaultShell, SectionTitle, withLang } from "@/components/fault-codes/FaultUi";
import { fetchFaultBrands, fetchFaultSearch } from "@/lib/fault-codes/api";
import { fcCopy } from "@/lib/fault-codes/copy";
import { faultAlternates, faultPath, langOf } from "@/lib/fault-codes/seo";

type Search = Promise<{ lang?: string; q?: string }>;

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const sp = await searchParams;
  const lang = langOf(sp.lang);
  const t = fcCopy(lang);
  const brands = await fetchFaultBrands();
  return {
    title: { absolute: t.metaHome },
    description: t.metaHomeDesc,
    alternates: faultAlternates(faultPath(), lang),
    openGraph: { title: t.metaHome, description: t.metaHomeDesc, type: "website" },
    // Search results and an empty library are not landing pages.
    robots: sp.q || brands.length === 0 ? { index: false, follow: true } : undefined,
  };
}

export default async function FaultCodesHome({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const lang = langOf(sp.lang);
  const t = fcCopy(lang);
  const q = String(sp.q ?? "").trim().slice(0, 60);
  const [brands, hits] = await Promise.all([fetchFaultBrands(), q ? fetchFaultSearch(q) : Promise.resolve([])]);
  const name = (b: { name: string; nameAr: string | null }) => (lang === "ar" && b.nameAr ? b.nameAr : b.name);

  return (
    <FaultShell lang={lang} path={faultPath()} crumbs={[{ label: t.home, href: "/" }, { label: t.library }]} title={t.heroTitle} lead={t.heroLead}>
      <FaultSearchForm lang={lang} q={q} />

      {q ? (
        <section aria-live="polite">
          <SectionTitle>{hits.length ? t.results(hits.length, q) : t.noResults(q)}</SectionTitle>
          {hits.length ? (
            <ul className="divide-y divide-divider rounded-lg border border-border bg-card">
              {hits.map((h) => (
                <li key={h.path}>
                  <Link href={withLang(h.path, lang)} className="flex min-h-14 flex-col gap-1 px-4 py-3 hover:bg-surface">
                    <span className="font-bold">
                      <span dir="ltr" className="font-mono">
                        {h.code}
                      </span>{" "}
                      · {name(h.brand)} {h.model.name}
                      {h.model.version ? ` ${h.model.version}` : ""}
                    </span>
                    <span className="line-clamp-2 text-sm text-muted-foreground">{lang === "en" && h.meaningEn ? h.meaningEn : h.meaningAr}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {brands.length ? (
        <section>
          <SectionTitle>{t.brands}</SectionTitle>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {brands.map((b) => (
              <li key={b.slug} className="rounded-lg border border-border bg-card p-4">
                <Link href={withLang(faultPath(b.slug), lang)} className="text-lg font-bold hover:underline">
                  {name(b)}
                </Link>
                <p className="text-sm text-muted-foreground">{t.codes(b.codes)}</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {b.models.map((m) => (
                    <li key={m.slug}>
                      <Link
                        href={withLang(faultPath(b.slug, m.slug), lang)}
                        dir="ltr"
                        className="inline-flex min-h-10 items-center rounded-md border border-border px-3 text-sm hover:bg-surface"
                      >
                        {m.name}
                        {m.version ? ` ${m.version}` : ""}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <FaultEmpty lang={lang} />
      )}

      <FaultLearnMore lang={lang} />
    </FaultShell>
  );
}
