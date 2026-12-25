import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CardSheet } from "@/components/fault-codes/CardSheet";
import { FaultReader } from "@/components/fault-codes/FaultReader";
import { FaultLearnMore, FaultMissing, FaultShell, withLang } from "@/components/fault-codes/FaultUi";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { fetchFaultModel } from "@/lib/fault-codes/api";
import { fcCopy } from "@/lib/fault-codes/copy";
import { boardLabel } from "@/lib/fault-codes/reader";
import { faultAlternates, faultPath, faultUrl, langOf } from "@/lib/fault-codes/seo";

type Params = Promise<{ brand: string; model: string }>;
type Search = Promise<{ lang?: string; q?: string }>;

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: Search }): Promise<Metadata> {
  const p = await params;
  const lang = langOf((await searchParams).lang);
  const model = await fetchFaultModel(decodeURIComponent(p.brand), decodeURIComponent(p.model));
  if (!model) return { robots: { index: false } };
  const t = fcCopy(lang);
  const board = boardLabel({ brand: model.brand, model }, lang);
  return {
    title: { absolute: t.metaModel(board) },
    description: t.metaModelDesc(board, model.codes.length),
    alternates: faultAlternates(faultPath(model.brand.slug, model.slug), lang),
    openGraph: { title: t.metaModel(board), description: t.metaModelDesc(board, model.codes.length), type: "website" },
  };
}

export default async function FaultModelPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const p = await params;
  const sp = await searchParams;
  const lang = langOf(sp.lang);
  const model = await fetchFaultModel(decodeURIComponent(p.brand), decodeURIComponent(p.model));
  if (!model) notFound();
  const t = fcCopy(lang);
  const board = boardLabel({ brand: model.brand, model }, lang);
  const brandName = lang === "ar" && model.brand.nameAr ? model.brand.nameAr : model.brand.name;

  return (
    <FaultShell
      lang={lang}
      path={faultPath(model.brand.slug, model.slug)}
      crumbs={[
        { label: t.home, href: "/" },
        { label: t.library, href: withLang(faultPath(), lang) },
        { label: brandName, href: withLang(faultPath(model.brand.slug), lang) },
        { label: board },
      ]}
      title={t.metaModel(board).replace(/ \| .*$/, "")}
      lead={t.metaModelDesc(board, model.codes.length)}
    >
      <BreadcrumbJsonLd
        trail={[
          { name: t.library, url: faultUrl(faultPath(), lang) },
          { name: brandName, url: faultUrl(faultPath(model.brand.slug), lang) },
          { name: board, url: faultUrl(faultPath(model.brand.slug, model.slug), lang) },
        ]}
      />
      <FaultReader lang={lang} board={board} base={faultPath(model.brand.slug, model.slug)} codes={model.codes} initialQuery={String(sp.q ?? "").trim().slice(0, 60)} note={t.boardNote} />
      {lang === "ar" ? <CardSheet brand={model.brand.slug} model={model.slug} board={board} /> : null}
      <FaultMissing lang={lang} />
      <FaultLearnMore lang={lang} />
    </FaultShell>
  );
}
