import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ChevronDown, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CodePlace } from "@/components/fault-codes/CodePlace";
import { FaultMissing, FaultShell, SectionTitle, withLang } from "@/components/fault-codes/FaultUi";
import { SegmentDisplay, SegmentTile } from "@/components/fault-codes/SegmentDisplay";
import { ShareCode } from "@/components/fault-codes/ShareCode";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { JsonLd } from "@/components/seo/JsonLd";
import { guideHref, partCard } from "@/components/guides/guide-data";
import { spotOn } from "@/content/guides/places";
import { fetchFaultCode } from "@/lib/fault-codes/api";
import { fcCopy } from "@/lib/fault-codes/copy";
import { boardLabel, topicLabel } from "@/lib/fault-codes/reader";
import { faultRequestHref } from "@/lib/fault-codes/request";
import { codeJsonLd, faultAlternates, faultPath, faultUrl, langOf } from "@/lib/fault-codes/seo";

type Params = Promise<{ brand: string; model: string; code: string }>;
type Search = Promise<{ lang?: string }>;

async function load(p: Awaited<Params>) {
  return fetchFaultCode(decodeURIComponent(p.brand), decodeURIComponent(p.model), decodeURIComponent(p.code));
}

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: Search }): Promise<Metadata> {
  const lang = langOf((await searchParams).lang);
  const c = await load(await params);
  if (!c) return { robots: { index: false } };
  const t = fcCopy(lang);
  const board = boardLabel(c, lang);
  const title = `${t.codeTitle(c.code, board)} | ${lang === "en" ? "Montra" : "مونترا"}`;
  const meaning = lang === "en" && c.meaningEn ? c.meaningEn : c.meaningAr;
  const description = t.codeMeta(c.code, board, meaning).slice(0, 160);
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
  const board = boardLabel(c, lang);
  const brandName = !en && c.brand.nameAr ? c.brand.nameAr : c.brand.name;
  const meaning = en && c.meaningEn ? c.meaningEn : c.meaningAr;
  const causes = en && c.causesEn.length ? c.causesEn : c.causesAr;
  const steps = en && c.checkStepsEn.length ? c.checkStepsEn : c.checkStepsAr;
  const path = faultPath(c.brand.slug, c.model.slug, c.codeSlug);
  const url = faultUrl(path, lang);
  const partName = (p: { name: string; nameAr: string | null }) => (!en && p.nameAr ? p.nameAr : p.name);
  const base = { brand: c.brand.name, model: c.model.name, version: c.model.version, board, code: c.code, locale: lang };
  const note = en ? c.displayNoteEn || c.displayNoteAr : c.displayNoteAr;
  // On a card that writes its codes, a note («CAM TIMOUT ERR») is text, not a shape to draw.
  const drawn = [c, ...c.siblings].some((x) => x.segments);
  const shown = drawn && (c.segments || note);
  const second = en ? c.meaningAr : c.meaningEn;
  const guides = c.guides ?? [];
  // The card's catalogue gives no steps: the general order of checks of the first guide, named as such.
  const general = steps.length || en ? null : guides.find((g) => g.checksAr?.length);
  // The place card already leads to the first guide that is a part of the lift.
  const placed = en ? undefined : guides.find((g) => spotOn(g.slug));
  const more = guides.filter((g) => g !== placed);
  const hrefOf = (slug: string) => withLang(faultPath(c.brand.slug, c.model.slug, slug), lang);
  const row = [...c.siblings, c].sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
  const at = row.findIndex((x) => x.codeSlug === c.codeSlug);
  const [prev, next] = [row[at - 1], row[at + 1]];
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
        { label: board, href: withLang(faultPath(c.brand.slug, c.model.slug), lang) },
        { label: c.code },
      ]}
      title={t.codeTitle(c.code, board)}
    >
      <JsonLd data={codeJsonLd({ url, lang, question: t.codeQuestion(c.code, board), meaning, causes, steps, title: t.codeTitle(c.code, board) })} />
      <BreadcrumbJsonLd
        trail={[
          { name: t.library, url: faultUrl(faultPath(), lang) },
          { name: brandName, url: faultUrl(faultPath(c.brand.slug), lang) },
          { name: board, url: faultUrl(faultPath(c.brand.slug, c.model.slug), lang) },
          { name: c.code, url },
        ]}
      />

      <section className="overflow-hidden rounded-xl border border-border bg-card sm:flex">
        {shown ? (
          <figure className="flex items-center justify-center gap-6 bg-ink p-6 text-ink-foreground sm:w-56 sm:shrink-0 sm:flex-col sm:gap-4">
            <SegmentDisplay lit={c.segments ?? ""} flashing={!c.segments} label={c.segments ? t.shapeOf(c.code) : (note ?? "")} className="h-36 w-auto sm:h-48" />
            <figcaption className="text-center text-sm text-on-ink-muted">{c.segments ? t.onDisplay : note}</figcaption>
          </figure>
        ) : null}
        <div className="p-5 md:p-7">
          <h2 className="text-sm font-semibold text-muted-foreground">
            {t.meaning}
            {c.topic ? ` · ${topicLabel(c.topic, lang)}` : ""}
          </h2>
          <p className="mt-1 text-2xl font-bold leading-relaxed">{meaning}</p>
          {second ? (
            <p dir={en ? "rtl" : "ltr"} lang={en ? "ar" : "en"} className="mt-1 text-end text-[15px] text-muted-foreground">
              {second}
            </p>
          ) : null}
          {!drawn && note ? (
            <p className="mt-3 text-[15px] font-semibold">
              <bdi>{note}</bdi>
            </p>
          ) : null}
          <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <Button asChild size="lg" title={t.requestLead}>
              <Link href={mainHref}>{t.requestPart}</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/technicians/request">{t.hireTech}</Link>
            </Button>
            <span className="col-span-2 grid sm:col-auto">
              <ShareCode url={url} title={t.codeTitle(c.code, board)} label={t.share} copied={t.copied} />
            </span>
          </div>
        </div>
      </section>

      {en ? null : <CodePlace guides={guides.map((g) => g.slug)} title={t.place} open={t.openPlace} />}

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

      {general ? (
        <section>
          <SectionTitle>{t.generalSteps(general.titleAr.split(":")[0])}</SectionTitle>
          <p className="mb-3 flex gap-2 rounded-md bg-warning-soft p-3 text-sm text-warning-text">
            <AlertTriangle className="size-4 shrink-0" />
            {t.stepsWarn}
          </p>
          <ol className="list-decimal space-y-2 ps-6 text-[15px] leading-relaxed">
            {general.checksAr?.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        </section>
      ) : null}

      {more.length ? (
        <section>
          <SectionTitle>{t.guidesTitle}</SectionTitle>
          <ul className="grid gap-3 sm:grid-cols-2">
            {more.map((g) => {
              const part = partCard(g.slug);
              return (
                <li key={g.slug}>
                  <Link href={guideHref(g.slug)} dir="rtl" lang="ar" className="focus-ring flex h-full items-center gap-4 rounded-lg border border-border bg-card p-3 hover:border-action/50">
                    {part ? <img src={part.thumb} alt="" width={72} height={54} loading="lazy" className="h-14 w-18 shrink-0 rounded-md bg-photo object-contain" /> : <BookOpen className="mx-2 size-5 shrink-0 text-action-text" />}
                    <span className="min-w-0">
                      <span className="block font-bold leading-6">{g.titleAr}</span>
                      <span className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{g.summaryAr}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {steps.length || general ? null : (
            <p className="mt-3 flex gap-2 text-sm text-muted-foreground">
              <AlertTriangle className="mt-1 size-4 shrink-0" />
              {t.stepsWarn}
            </p>
          )}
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
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">{t.otherCodes}</h2>
            <nav className="flex gap-2">
              {prev ? (
                <Button asChild size="sm" variant="outline">
                  <Link href={hrefOf(prev.codeSlug)} rel="prev">
                    {en ? <ArrowLeft className="size-4" /> : <ArrowRight className="size-4" />}
                    {t.prevCode} {prev.code}
                  </Link>
                </Button>
              ) : null}
              {next ? (
                <Button asChild size="sm" variant="outline">
                  <Link href={hrefOf(next.codeSlug)} rel="next">
                    {t.nextCode} {next.code}
                    {en ? <ArrowRight className="size-4" /> : <ArrowLeft className="size-4" />}
                  </Link>
                </Button>
              ) : null}
            </nav>
          </div>
          <details className="group">
            <summary className="focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between rounded-lg border border-border bg-card px-4 font-semibold hover:bg-surface [&::-webkit-details-marker]:hidden">
              {t.allCodes(row.length)}
              <ChevronDown className="size-5 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7 lg:grid-cols-9">
              {row
                .filter((s) => s.codeSlug !== c.codeSlug)
                .map((s) => (
                  <li key={s.codeSlug}>
                    <Link
                      href={hrefOf(s.codeSlug)}
                      title={en && s.meaningEn ? s.meaningEn : s.meaningAr}
                      className="focus-ring flex min-h-11 flex-col items-center gap-2 rounded-lg border border-border bg-card p-2 hover:border-action/50"
                    >
                      {drawn && (s.segments || s.displayNoteAr) ? <SegmentTile lit={s.segments ?? ""} flashing={!s.segments} label={t.shapeOf(s.code)} /> : null}
                      <span className="text-sm font-bold tabular-nums">{s.code}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </details>
        </section>
      ) : null}

      <FaultMissing lang={lang} />
    </FaultShell>
  );
}
