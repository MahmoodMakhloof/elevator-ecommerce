import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FaultLearnMore, FaultShell, SectionTitle, withLang } from "@/components/fault-codes/FaultUi";
import { fetchFaultBrand } from "@/lib/fault-codes/api";
import { fcCopy } from "@/lib/fault-codes/copy";
import { boardLabel } from "@/lib/fault-codes/reader";
import { faultAlternates, faultPath, langOf } from "@/lib/fault-codes/seo";

type Params = Promise<{ brand: string }>;
type Search = Promise<{ lang?: string }>;

const codesOf = (brand: { models: { codes: number }[] }) => brand.models.reduce((n, m) => n + m.codes, 0);

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: Search }): Promise<Metadata> {
  const { brand: slug } = await params;
  const lang = langOf((await searchParams).lang);
  const brand = await fetchFaultBrand(decodeURIComponent(slug));
  if (!brand) return { robots: { index: false } };
  const t = fcCopy(lang);
  const nm = lang === "ar" && brand.nameAr ? brand.nameAr : brand.name;
  const title = t.metaBrand(nm, brand.name);
  const description = t.metaBrandDesc(nm, codesOf(brand));
  return {
    title: { absolute: title },
    description,
    alternates: faultAlternates(faultPath(brand.slug), lang),
    openGraph: { title, description, type: "website" },
  };
}

export default async function FaultBrandPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { brand: slug } = await params;
  const lang = langOf((await searchParams).lang);
  const brand = await fetchFaultBrand(decodeURIComponent(slug));
  if (!brand) notFound();
  const t = fcCopy(lang);
  const nm = lang === "ar" && brand.nameAr ? brand.nameAr : brand.name;

  return (
    <FaultShell
      lang={lang}
      path={faultPath(brand.slug)}
      crumbs={[{ label: t.home, href: "/" }, { label: t.library, href: withLang(faultPath(), lang) }, { label: nm }]}
      title={t.metaBrand(nm, brand.name).replace(/ \| .*$/, "")}
      lead={t.metaBrandDesc(nm, codesOf(brand))}
    >
      <section>
        <SectionTitle>{t.models}</SectionTitle>
        <ul className="grid gap-3 sm:grid-cols-2">
          {brand.models.map((m) => (
            <li key={m.slug}>
              <Link
                href={withLang(faultPath(brand.slug, m.slug), lang)}
                className="flex min-h-16 items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 hover:bg-surface"
              >
                <span className="font-bold">{boardLabel({ brand, model: m }, lang)}</span>
                <span className="text-sm text-muted-foreground">{t.codes(m.codes)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <FaultLearnMore lang={lang} />
    </FaultShell>
  );
}
