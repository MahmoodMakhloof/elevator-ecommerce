import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FaultLearnMore, FaultShell, SectionTitle, withLang } from "@/components/fault-codes/FaultUi";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { JsonLd } from "@/components/seo/JsonLd";
import { fetchFaultCode } from "@/lib/fault-codes/api";
import { fcCopy } from "@/lib/fault-codes/copy";
import { faultRequestHref } from "@/lib/fault-codes/request";
import { codeJsonLd, faultAlternates, faultPath, faultUrl, langOf } from "@/lib/fault-codes/seo";

type Params = Promise<{ brand: string; model: string; code: string }>;
type Search = Promise<{ lang?: string }>;

async function load(p: Awaited<Params>) {
  return fetchFaultCode(decodeURIComponent(p.brand), decodeURIComponent(p.model), decodeURIComponent(p.code));
}

const boardOf = (c: { brand: { name: string }; model: { name: string; version: string | null } }) =>
  [c.brand.name, c.model.name, c.model.version].filter(Boolean).join(" ");

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: Search }): Promise<Metadata> {
  const lang = langOf((await searchParams).lang);
  const c = await load(await params);
  if (!c) return { robots: { index: false } };
  const t = fcCopy(lang);
  const title = `${t.codeTitle(c.code, boardOf(c))} | ${lang === "en" ? "Montra" : "مونترا"}`;
  const meaning = lang === "en" && c.meaningEn ? c.meaningEn : c.meaningAr;
  const description = meaning.slice(0, 155);
  return {
    title: { absolute: title },
    description,
    alternates: faultAlternates(faultPath(c.brand.slug, c.model.slug, c.codeSlug), lang),
    openGraph: { title, description, type: "article" },
  };
}

export default async function FaultCodeDetail({ params, searchParams }: { params: Params; searchParams: Search }) {
  const lang = langOf((await searchParams).lang);
  const c = await load(await params);
  if (!c) notFound();
  const t = fcCopy(lang);
  const en = lang === "en";
  const board = boardOf(c);
  const brandName = !en && c.brand.nameAr ? c.brand.nameAr : c.brand.name;
  const meaning = en && c.meaningEn ? c.meaningEn : c.meaningAr;
  const causes = en && c.causesEn.length ? c.causesEn : c.causesAr;
  const steps = en && c.checkStepsEn.length ? c.checkStepsEn : c.checkStepsAr;
  const path = faultPath(c.brand.slug, c.model.slug, c.codeSlug);
  const url = faultUrl(path, lang);
  const partName = (p: { name: string; nameAr: string | null }) => (!en && p.nameAr ? p.nameAr : p.name);
  const base = { brand: c.brand.name, model: c.model.name, version: c.model.version, code: c.code, locale: lang };
  const firstItem = c.relatedItems[0];
  const firstCat = c.relatedCategories[0];
  const mainHref = faultRequestHref({
    ...base,
    part: firstItem ? partName(firstItem) : firstCat ? partName(firstCat) : null,
    categoryId: firstItem?.categoryId ?? firstCat?.id ?? null,
  });
  const reviewed = c.reviewedAt ? new Date(c.reviewedAt).toLocaleDateString(en ? "en-GB" : "ar-EG-u-nu-latn", { year: "numeric", month: "long", day: "numeric" }) : null;

  return (
    <FaultShell
      lang={lang}
      path={path}
      crumbs={[
        { label: t.home, href: "/" },
        { label: t.library, href: withLang(faultPath(), lang) },
        { label: brandName, href: withLang(faultPath(c.brand.slug), lang) },
        { label: c.model.name, href: withLang(faultPath(c.brand.slug, c.model.slug), lang) },
        { label: c.code },
      ]}
      title={t.codeTitle(c.code, board)}
    >
      <JsonLd data={codeJsonLd({ url, lang, question: t.codeQuestion(c.code, board), meaning, causes, steps, title: t.codeTitle(c.code, board) })} />
      <BreadcrumbJsonLd
        trail={[
          { name: t.library, url: faultUrl(faultPath(), lang) },
          { name: brandName, url: faultUrl(faultPath(c.brand.slug), lang) },
          { name: c.model.name, url: faultUrl(faultPath(c.brand.slug, c.model.slug), lang) },
          { name: c.code, url },
        ]}
      />

      <section className="rounded-lg border border-border bg-card p-5">
        <SectionTitle>{t.meaning}</SectionTitle>
        <p className="text-[17px] leading-relaxed">{meaning}</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button asChild size="xl">
            <Link href={mainHref}>{t.requestPart}</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/technicians/request">{t.hireTech}</Link>
          </Button>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{t.requestLead}</p>
      </section>

      {causes.length ? (
        <section>
          <SectionTitle>{t.causes}</SectionTitle>
          <ul className="space-y-2">
            {causes.map((x) => (
              <li key={x} className="flex gap-2 text-[15px] leading-relaxed">
                <CheckCircle2 className="mt-1 size-4 shrink-0 text-action" />
                {x}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {steps.length ? (
        <section>
          <SectionTitle>{t.steps}</SectionTitle>
          <p className="mb-3 flex gap-2 rounded-md bg-warning-soft p-3 text-sm text-warning-text">
            <AlertTriangle className="size-4 shrink-0" />
            {t.stepsWarn}
          </p>
          <ol className="list-decimal space-y-2 ps-6 text-[15px] leading-relaxed">
            {steps.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        </section>
      ) : null}

      {c.relatedItems.length || c.relatedCategories.length ? (
        <section>
          <SectionTitle>{t.relatedParts}</SectionTitle>
          <ul className="grid gap-2 sm:grid-cols-2">
            {c.relatedItems.map((it) => (
              <li key={it.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
                {it.slug ? (
                  <Link href={`/items/${it.slug}`} className="font-semibold hover:underline">
                    {partName(it)}
                  </Link>
                ) : (
                  <span className="font-semibold">{partName(it)}</span>
                )}
                <Button asChild size="sm" variant="outline">
                  <Link href={faultRequestHref({ ...base, part: partName(it), categoryId: it.categoryId })}>{t.requestPart}</Link>
                </Button>
              </li>
            ))}
            {c.relatedCategories.map((cat) => (
              <li key={cat.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
                <Link href={`/categories/${cat.slug}`} className="font-semibold hover:underline">
                  {partName(cat)}
                </Link>
                <Button asChild size="sm" variant="outline">
                  <Link href={faultRequestHref({ ...base, part: partName(cat), categoryId: cat.id })}>{t.requestPart}</Link>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-lg border border-border bg-surface p-4 text-sm">
        <p>
          <span className="font-semibold">{t.source}: </span>
          {t.sourceKind[c.source.type] ?? c.source.type} — {c.source.note}
          {c.source.url ? (
            <>
              {" "}
              <a href={c.source.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-action-text underline-offset-4 hover:underline">
                <ExternalLink className="size-3.5" />
                {en ? "link" : "الرابط"}
              </a>
            </>
          ) : null}
        </p>
        {reviewed ? (
          <p className="mt-1 text-muted-foreground">
            {t.reviewed}: {reviewed}
          </p>
        ) : null}
      </section>

      {c.siblings.length ? (
        <section>
          <SectionTitle>{t.otherCodes}</SectionTitle>
          <ul className="flex flex-wrap gap-2">
            {c.siblings.map((s) => (
              <li key={s.codeSlug}>
                <Link
                  href={withLang(faultPath(c.brand.slug, c.model.slug, s.codeSlug), lang)}
                  dir="ltr"
                  className="inline-flex min-h-11 items-center rounded-md border border-border bg-card px-3 font-mono text-sm hover:bg-surface"
                >
                  {s.code}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <FaultLearnMore lang={lang} />
    </FaultShell>
  );
}
