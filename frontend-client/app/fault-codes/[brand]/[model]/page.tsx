import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FaultLearnMore, FaultShell, SectionTitle, withLang } from "@/components/fault-codes/FaultUi";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { fetchFaultModel } from "@/lib/fault-codes/api";
import { fcCopy } from "@/lib/fault-codes/copy";
import { faultAlternates, faultPath, faultUrl, langOf } from "@/lib/fault-codes/seo";

type Params = Promise<{ brand: string; model: string }>;
type Search = Promise<{ lang?: string }>;

const boardName = (m: { name: string; version: string | null; brand: { name: string } }) => [m.brand.name, m.name, m.version].filter(Boolean).join(" ");

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: Search }): Promise<Metadata> {
  const p = await params;
  const lang = langOf((await searchParams).lang);
  const model = await fetchFaultModel(decodeURIComponent(p.brand), decodeURIComponent(p.model));
  if (!model) return { robots: { index: false } };
  const t = fcCopy(lang);
  const board = boardName(model);
  return {
    title: { absolute: t.metaModel(board) },
    description: t.metaModelDesc(board, model.codes.length),
    alternates: faultAlternates(faultPath(model.brand.slug, model.slug), lang),
    openGraph: { title: t.metaModel(board), description: t.metaModelDesc(board, model.codes.length), type: "website" },
  };
}

export default async function FaultModelPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const p = await params;
  const lang = langOf((await searchParams).lang);
  const model = await fetchFaultModel(decodeURIComponent(p.brand), decodeURIComponent(p.model));
  if (!model) notFound();
  const t = fcCopy(lang);
  const board = boardName(model);
  const brandName = lang === "ar" && model.brand.nameAr ? model.brand.nameAr : model.brand.name;

  return (
    <FaultShell
      lang={lang}
      path={faultPath(model.brand.slug, model.slug)}
      crumbs={[
        { label: t.home, href: "/" },
        { label: t.library, href: withLang(faultPath(), lang) },
        { label: brandName, href: withLang(faultPath(model.brand.slug), lang) },
        { label: model.name },
      ]}
      title={t.metaModel(board).replace(/ \| .*$/, "")}
      lead={t.metaModelDesc(board, model.codes.length)}
    >
      <BreadcrumbJsonLd
        trail={[
          { name: t.library, url: faultUrl(faultPath(), lang) },
          { name: brandName, url: faultUrl(faultPath(model.brand.slug), lang) },
          { name: model.name, url: faultUrl(faultPath(model.brand.slug, model.slug), lang) },
        ]}
      />
      <section>
        <SectionTitle>{t.codes(model.codes.length)}</SectionTitle>
        <ul className="divide-y divide-divider rounded-lg border border-border bg-card">
          {model.codes.map((c) => (
            <li key={c.codeSlug}>
              <Link
                href={withLang(faultPath(model.brand.slug, model.slug, c.codeSlug), lang)}
                className="flex min-h-14 items-start gap-4 px-4 py-3 hover:bg-surface"
              >
                <span dir="ltr" className="min-w-16 font-mono text-lg font-bold">
                  {c.code}
                </span>
                <span className="line-clamp-2 text-[15px] text-muted-foreground">{lang === "en" && c.meaningEn ? c.meaningEn : c.meaningAr}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <FaultLearnMore lang={lang} />
    </FaultShell>
  );
}
