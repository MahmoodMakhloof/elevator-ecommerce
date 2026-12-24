import Link from "next/link";
import { BookOpen, Cpu, MessageCircle, Search, ShieldCheck, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FAULT_ARTICLE_PATH, GUIDE_PATHS, fcCopy } from "@/lib/fault-codes/copy";
import type { FcLang } from "@/lib/fault-codes/seo";
import { getSiteConfig, whatsappHref } from "@/lib/site-config";

/** Shared server components of the /fault-codes pages (growth item 3). */

export function withLang(path: string, lang: FcLang): string {
  return lang === "en" ? `${path}?lang=en` : path;
}

export function FaultShell({
  lang,
  path,
  crumbs,
  title,
  lead,
  children,
}: {
  lang: FcLang;
  /** This page's raw path, for the language switch. */
  path: string;
  crumbs: Array<{ label: string; href?: string }>;
  title: string;
  lead?: string;
  children: React.ReactNode;
}) {
  const t = fcCopy(lang);
  return (
    <div dir={lang === "en" ? "ltr" : "rtl"} lang={lang} className="pb-20">
      <section className="bg-scrim text-scrim-foreground">
        <div className="container mx-auto max-w-5xl px-5 py-5 md:py-11 lg:px-8">
          <div className="mb-3 flex items-start justify-between gap-3 md:mb-6">
            <nav aria-label={lang === "en" ? "Breadcrumb" : "مسار التنقل"} className="min-w-0 py-3 text-sm leading-relaxed text-scrim-foreground/70">
              {crumbs.map((c, i) => (
                <span key={i}>
                  {i > 0 ? <span className="mx-2">/</span> : null}
                  {c.href ? (
                    <Link href={c.href} className="hover:text-scrim-foreground">
                      <bdi>{c.label}</bdi>
                    </Link>
                  ) : (
                    <bdi aria-current="page">{c.label}</bdi>
                  )}
                </span>
              ))}
            </nav>
            <Link
              href={lang === "en" ? path : `${path}?lang=en`}
              hrefLang={lang === "en" ? "ar" : "en"}
              className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-scrim-foreground/80 underline-offset-4 hover:underline"
            >
              {t.langSwitch}
            </Link>
          </div>
          <h1 className="text-3xl font-bold leading-tight md:text-4xl">{title}</h1>
          {lead ? <p className="mt-3 max-w-3xl text-base leading-relaxed text-scrim-foreground/80">{lead}</p> : null}
        </div>
      </section>
      <div className="container mx-auto max-w-5xl space-y-8 px-5 pt-5 md:pt-8 lg:px-8">{children}</div>
    </div>
  );
}

export function FaultSearchForm({ lang, q = "" }: { lang: FcLang; q?: string }) {
  const t = fcCopy(lang);
  return (
    <form action="/fault-codes" method="get" role="search" className="flex flex-col gap-2 sm:flex-row sm:items-end">
      {lang === "en" ? <input type="hidden" name="lang" value="en" /> : null}
      <label className="flex-1 text-sm font-semibold">
        {t.searchLabel}
        <input
          name="q"
          defaultValue={q}
          maxLength={60}
          placeholder={t.searchPlaceholder}
          className="focus-ring mt-1 block h-12 w-full rounded-md border border-border-strong bg-card px-3 text-base font-normal"
        />
      </label>
      <Button type="submit" size="lg">
        <Search className="size-5" />
        {t.search}
      </Button>
    </form>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-xl font-bold">{children}</h2>;
}

/** Why the library is model-specific, and where to read more (internal links). */
export function FaultLearnMore({ lang }: { lang: FcLang }) {
  const t = fcCopy(lang);
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <ShieldCheck className="size-5 text-action" />
        {t.whyTitle}
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{t.whyBody}</p>
      <ul className="mt-3 flex flex-col gap-1 text-[15px] font-semibold">
        <li>
          <Link href={FAULT_ARTICLE_PATH} className="inline-flex min-h-11 items-center gap-2 text-action-text hover:underline">
            <BookOpen className="size-4" />
            {t.readArticle}
          </Link>
        </li>
        <li>
          <Link href={GUIDE_PATHS.control} className="inline-flex min-h-11 items-center gap-2 text-action-text hover:underline">
            <Cpu className="size-4" />
            {t.controlGuide}
          </Link>
        </li>
        <li>
          <Link href={GUIDE_PATHS.inverter} className="inline-flex min-h-11 items-center gap-2 text-action-text hover:underline">
            <Cpu className="size-4" />
            {t.inverterGuide}
          </Link>
        </li>
        <li>
          <Link href={GUIDE_PATHS.hub} className="inline-flex min-h-11 items-center gap-2 text-action-text hover:underline">
            <Wrench className="size-4" />
            {t.guides}
          </Link>
        </li>
      </ul>
    </section>
  );
}

/** A code we do not have: technicians send it, we add it after review. */
export async function FaultMissing({ lang }: { lang: FcLang }) {
  const t = fcCopy(lang);
  const href = whatsappHref((await getSiteConfig()).contact.whatsapp, t.missingMessage);
  if (!href) return null;
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-lg font-bold">{t.missingTitle}</h2>
        <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{t.missingBody}</p>
      </div>
      <Button asChild size="lg" variant="outline" className="shrink-0">
        <a href={href} target="_blank" rel="noopener noreferrer">
          <MessageCircle className="size-4" />
          {t.missingButton}
        </a>
      </Button>
    </section>
  );
}

export function FaultEmpty({ lang }: { lang: FcLang }) {
  const t = fcCopy(lang);
  return (
    <section className="rounded-lg border border-dashed border-border-strong bg-surface p-6">
      <h2 className="text-lg font-bold">{t.emptyTitle}</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{t.emptyBody}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button asChild size="lg">
          <Link href="/market">{t.requestPart}</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/technicians/request">{t.hireTech}</Link>
        </Button>
      </div>
    </section>
  );
}
