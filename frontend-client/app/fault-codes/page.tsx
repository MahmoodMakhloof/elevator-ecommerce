import type { Metadata } from "next";
import Link from "next/link";
import { CardSheet } from "@/components/fault-codes/CardSheet";
import { FaultReader } from "@/components/fault-codes/FaultReader";
import { FaultEmpty, FaultLearnMore, FaultMissing, FaultSearchForm, FaultShell, SectionTitle, withLang } from "@/components/fault-codes/FaultUi";
import { HubGuide } from "@/components/seo/HubGuide";
import { faultCodesHub } from "@/content/pages/fault-codes-hub.data";
import { SITE_URL } from "@/lib/seo/site";
import { fetchFaultBrands, fetchFaultModel, fetchFaultSearch } from "@/lib/fault-codes/api";
import { fcCopy } from "@/lib/fault-codes/copy";
import { boardLabel } from "@/lib/fault-codes/reader";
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
  const brands = await fetchFaultBrands();
  const boards = brands.flatMap((brand) => brand.models.map((model) => ({ brand, model })));
  // The card read by its lit bars opens here; the others have the same page of their own.
  const main = [...boards].sort((a, b) => (b.model.shapes ?? 0) - (a.model.shapes ?? 0) || b.model.codes - a.model.codes)[0];
  const many = boards.length > 1;
  const [board, hits] = await Promise.all([
    main ? fetchFaultModel(main.brand.slug, main.model.slug).catch(() => null) : null,
    many && q ? fetchFaultSearch(q) : Promise.resolve([]),
  ]);

  return (
    <>
    <FaultShell lang={lang} path={faultPath()} crumbs={[{ label: t.home, href: "/" }, { label: t.library }]} title={t.heroTitle} lead={t.heroLead}>
      {many ? <FaultSearchForm lang={lang} q={q} /> : null}

      {many && q ? (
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
                      · {boardLabel(h, lang)}
                    </span>
                    <span className="line-clamp-2 text-sm text-muted-foreground">{lang === "en" && h.meaningEn ? h.meaningEn : h.meaningAr}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {board && main ? (
        <>
          {many ? (
            <nav aria-label={t.boards}>
              <SectionTitle>{t.boards}</SectionTitle>
              <ul className="flex flex-wrap gap-2">
                {boards.map((b) => {
                  const here = b === main;
                  return (
                    <li key={`${b.brand.slug}/${b.model.slug}`}>
                      <Link
                        href={withLang(faultPath(b.brand.slug, b.model.slug), lang)}
                        className={`focus-ring inline-flex min-h-12 items-center gap-2 rounded-md border px-4 text-[15px] font-semibold ${here ? "border-ink bg-ink text-ink-foreground" : "border-border bg-card hover:bg-surface"}`}
                      >
                        {boardLabel(b, lang)}
                        <span className={`text-[13px] font-normal ${here ? "text-on-ink-muted" : "text-muted-foreground"}`}>{t.codes(b.model.codes)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          ) : null}
          <FaultReader
            lang={lang}
            board={boardLabel(main, lang)}
            base={faultPath(main.brand.slug, main.model.slug)}
            codes={board.codes}
            initialQuery={many ? "" : q}
            note={many ? t.boardNote : t.onlyBoard(boardLabel(main, lang))}
          />
          {lang === "ar" ? <CardSheet brand={main.brand.slug} model={main.model.slug} board={boardLabel(main, lang)} /> : null}
          <FaultMissing lang={lang} />
        </>
      ) : (
        <FaultEmpty lang={lang} />
      )}

      <FaultLearnMore lang={lang} />
    </FaultShell>
      {/* The guide is Arabic; the English view stays the reader alone. */}
      {lang === "ar" && !q ? <HubGuide content={faultCodesHub} url={`${SITE_URL}${faultPath()}`} title={faultCodesHub.h1Ar} /> : null}
    </>
  );
}
