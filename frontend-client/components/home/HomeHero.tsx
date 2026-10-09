"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Search, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MontraMarkMono } from "@/components/brand/MontraLogo";
import { CoreServiceArt } from "@/components/home/illustrations/CoreServiceArt";
import { CORE_SERVICES } from "@/lib/home/core-services";
import { heroBannerCopy, type HeroBanner } from "@/lib/home/hero-banner";
import { useI18n } from "@/lib/i18n";
import { useHeroSearchStore } from "@/lib/store/heroSearch.store";
import { cn } from "@/lib/utils";

/**
 * Home hero: the first screen, filling the viewport under the sticky header.
 *
 * Background: the first active admin banner's photo under the dark scrim
 * (chosen server-side in app/page.tsx), or the ink surface when there is
 * none. Copy: the banner's eyebrow, title and description, or the built-in
 * ones. Then a compact search (shared with the header box through the
 * hero-search store) and the four core services as illustrated tiles.
 *
 * There is no slider: the owner removed the carousel on 2026-10-08 and the
 * single-banner form came back on 2026-10-09. The trust row and popular
 * searches live in `TrustStrip` directly under the hero.
 */
/**
 * Only images on the API host go through the optimiser (the only remote
 * host in next.config.ts remotePatterns). Anything else is served as-is
 * rather than failing with a 400 from /_next/image.
 */
const API_ORIGIN = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL ?? "").origin;
  } catch {
    return null;
  }
})();
const canOptimize = (src: string) => !!API_ORIGIN && src.startsWith(`${API_ORIGIN}/uploads/`);

export function HomeHero({ banner = null }: { banner?: HeroBanner | null }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const lang = locale === "ar" ? "ar" : "en";
  const { query, setQuery } = useHeroSearchStore();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/items?search=${encodeURIComponent(q)}` : "/items");
  };

  const copy = banner
    ? heroBannerCopy(banner, locale)
    : {
        eyebrow: t.home.hero.badge,
        title: L("كل قطع غيار المصاعد، في مكان واحد", "Every elevator part. One marketplace."),
        description: L(
          "قطع غيار أصلية، تركيب أسانسيرات جديدة، وصيانة بمهندسين معتمدين — بأسعار واضحة وتوصيل لكل المحافظات.",
          "Genuine parts, new installations, and maintenance by certified engineers — with clear prices and delivery across Egypt.",
        ),
      };
  const image = banner?.image?.trim() || null;

  return (
    <section
      aria-label={L("الواجهة الرئيسية", "Home hero")}
      className={cn(
        "relative flex min-h-[calc(100dvh-var(--header-h))] flex-col justify-center overflow-hidden bg-ink text-ink-foreground",
        // A photo sits under a dark scrim in both themes, so the text tokens
        // flip to the scrim's light foreground.
        image && "[--ink-foreground:var(--scrim-foreground)]",
      )}
    >
      {image ? (
        <div className="absolute inset-0">
          <Image
            src={image}
            alt=""
            fill
            priority
            sizes="100vw"
            unoptimized={!canOptimize(image)}
            className="object-cover"
          />
          <div className="absolute inset-0 bg-scrim/70" />
          <div className="absolute inset-0 bg-gradient-to-t from-scrim/90 via-scrim/30 to-scrim/50" />
        </div>
      ) : (
        <>
          <div className="pointer-events-none absolute -top-32 h-[28rem] w-[28rem] rounded-full bg-electric/20 blur-3xl start-[-6rem]" />
          <div className="pointer-events-none absolute bottom-[-10rem] h-[26rem] w-[26rem] rounded-full bg-primary/25 blur-3xl end-[-6rem]" />
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-16 hidden text-ink-foreground opacity-[0.04] end-[-4rem] lg:block"
          >
            <MontraMarkMono className="h-[26rem] w-auto" />
          </span>
        </>
      )}
      <div className="pointer-events-none absolute inset-0 blueprint-grid opacity-40" />

      <div className="container relative z-10 mx-auto px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-14">
        <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
          {copy.eyebrow && (
            <Badge
              variant="outline"
              className="mb-3 border-ink-foreground/20 bg-ink-foreground/10 text-ink-foreground backdrop-blur-sm sm:mb-4"
            >
              <Zap className="h-3 w-3 text-electric" />
              {copy.eyebrow}
            </Badge>
          )}

          <h1 className="max-w-3xl text-balance text-[1.75rem] font-bold leading-[1.18] tracking-tight sm:text-4xl sm:leading-[1.12] lg:text-5xl">
            {copy.title}
          </h1>
          {copy.description && (
            <p className="mt-2.5 max-w-xl whitespace-pre-line text-balance text-sm leading-relaxed text-ink-foreground/75 sm:mt-4 sm:text-base lg:text-lg">
              {copy.description}
            </p>
          )}

          {banner?.link && (
            <Button variant="electric" size="lg" asChild className="mt-4">
              <Link href={banner.link}>
                {L("اكتشف المزيد", "Discover more")}
                <ArrowLeft className="h-4 w-4 ltr:rotate-180" />
              </Link>
            </Button>
          )}

          {/* search — shares its query with the header box */}
          <form
            onSubmit={handleSearch}
            role="search"
            className="relative mt-5 flex h-11 w-full max-w-xl items-stretch overflow-hidden rounded-lg bg-card shadow-lg ring-1 ring-ink-foreground/10 transition-shadow focus-within:ring-2 focus-within:ring-electric sm:mt-7 sm:h-12"
          >
            <Search className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground start-4" />
            <input
              type="search"
              id="home-hero-search"
              name="home-hero-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.items.searchPlaceholder}
              aria-label={t.items.searchPlaceholder}
              enterKeyHint="search"
              className="min-w-0 flex-1 bg-transparent text-start text-[15px] text-foreground outline-none placeholder:text-muted-foreground ps-12 pe-3 [&::-webkit-search-cancel-button]:hidden"
            />
            <button
              type="submit"
              className="m-1.5 flex shrink-0 items-center gap-2 rounded-md bg-electric px-4 text-sm font-semibold text-electric-foreground transition-colors hover:bg-electric-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-electric-foreground/60 sm:px-6"
            >
              <Search className="h-[18px] w-[18px] sm:hidden" />
              <span className="max-sm:sr-only">{t.common.search}</span>
            </button>
          </form>

          {/* core services */}
          <div className="mt-7 w-full sm:mt-10">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-foreground/60 sm:text-sm">
              {L("خدماتنا الأساسية", "Our core services")}
            </p>
            <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">
              {CORE_SERVICES.map((service) => (
                <li key={service.id}>
                  <Link
                    href={service.href}
                    className="group/tile flex h-full flex-col items-center gap-1.5 rounded-xl border border-ink-foreground/15 bg-ink-foreground/[0.08] p-3 text-center backdrop-blur-sm transition-colors hover:border-electric/60 hover:bg-ink-foreground/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric sm:gap-2 sm:p-4"
                  >
                    <CoreServiceArt id={service.id} className="h-16 w-auto text-ink-foreground sm:h-20" />
                    <span className="text-sm font-bold leading-tight sm:text-base">
                      {service.title[lang]}
                    </span>
                    <span className="line-clamp-2 text-[11px] leading-snug text-ink-foreground/65 sm:text-xs">
                      {service.hint[lang]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
