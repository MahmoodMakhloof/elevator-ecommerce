"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Headset, Search, ShieldCheck, Truck, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MontraMarkMono } from "@/components/brand/MontraLogo";
import { heroBannerCopy, type HeroBanner } from "@/lib/home/hero-banner";
import { useI18n } from "@/lib/i18n";
import { useHeroSearchStore } from "@/lib/store/heroSearch.store";
import { cn } from "@/lib/utils";

/** Common searches, straight to results. Bilingual, routes only. */
const POPULAR_SEARCHES: { ar: string; en: string; q: string }[] = [
  { ar: "موتور", en: "Motor", q: "موتور" },
  { ar: "حبال جر", en: "Ropes", q: "حبال" },
  { ar: "أبواب", en: "Doors", q: "باب" },
  { ar: "لوحة تحكم", en: "Controller", q: "لوحة" },
  { ar: "فرامل", en: "Brakes", q: "فرامل" },
];

/**
 * Home hero: one calm, static block — eyebrow, headline, one line of
 * description, a large search box, popular-search chips and a quiet trust
 * row, all in a single centred column.
 *
 * With no admin banner it sits on the ink surface with the built-in copy.
 * With one (the first active banner, chosen server-side in app/page.tsx) the
 * banner's image becomes the background under a dark scrim and its eyebrow,
 * title and description replace the built-in copy; a banner link adds one
 * button. There is deliberately no slider: the autoplay carousel, arrows,
 * dots and service cards were removed on 2026-10-08 at the owner's request,
 * and the banner feed came back the next day in this one-banner form.
 *
 * The search box shares its query with the header box via the hero-search
 * store, so typing here and scrolling up never loses the text.
 */
export function HomeHero({ banner = null }: { banner?: HeroBanner | null }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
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

  const trust = [
    { icon: ShieldCheck, label: L("قطع أصلية ومضمونة", "Genuine, guaranteed parts") },
    { icon: Truck, label: L("توصيل لكل محافظات مصر", "Delivery across Egypt") },
    { icon: Headset, label: L("دعم مهندسين متخصصين", "Specialist engineer support") },
  ];

  return (
    <section
      aria-label={L("الواجهة الرئيسية", "Home hero")}
      className={cn(
        "relative overflow-hidden bg-ink text-ink-foreground",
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
            className="object-cover"
          />
          <div className="absolute inset-0 bg-scrim/70" />
          <div className="absolute inset-0 bg-gradient-to-t from-scrim/90 via-scrim/30 to-scrim/50" />
        </div>
      ) : (
        <>
          {/* background texture: two soft light pools and the brand watermark */}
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

      <div className="container relative z-10 mx-auto px-4 py-10 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          {copy.eyebrow && (
            <Badge
              variant="outline"
              className="mb-4 border-ink-foreground/20 bg-ink-foreground/10 text-ink-foreground backdrop-blur-sm"
            >
              <Zap className="h-3 w-3 text-electric" />
              {copy.eyebrow}
            </Badge>
          )}

          <h1 className="text-balance text-3xl font-bold leading-[1.18] tracking-tight sm:text-4xl sm:leading-[1.12] lg:text-5xl">
            {copy.title}
          </h1>
          {copy.description && (
            <p className="mt-3 max-w-xl whitespace-pre-line text-balance text-sm leading-relaxed text-ink-foreground/75 sm:mt-4 sm:text-base lg:text-lg">
              {copy.description}
            </p>
          )}

          {/* search — shares its query with the header box */}
          <form
            onSubmit={handleSearch}
            role="search"
            className="relative mt-6 flex h-12 w-full max-w-xl items-stretch overflow-hidden rounded-lg bg-card shadow-lg ring-1 ring-ink-foreground/10 transition-shadow focus-within:ring-2 focus-within:ring-electric sm:mt-8 sm:h-[3.25rem]"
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

          {/* popular searches */}
          <div className="mt-3 flex w-full max-w-xl items-center gap-2 text-[13px] max-sm:overflow-x-auto max-sm:pb-1 sm:flex-wrap sm:justify-center scrollbar-hide">
            <span className="shrink-0 text-ink-foreground/55">{L("بحث شائع:", "Popular:")}</span>
            {POPULAR_SEARCHES.map((p) => (
              <Link
                key={p.q}
                href={`/items?search=${encodeURIComponent(p.q)}`}
                className="shrink-0 whitespace-nowrap rounded-full border border-ink-foreground/15 bg-ink-foreground/[0.07] px-3 py-1 font-medium text-ink-foreground/85 backdrop-blur-sm transition-colors hover:border-electric/60 hover:text-ink-foreground"
              >
                {L(p.ar, p.en)}
              </Link>
            ))}
          </div>

          {banner?.link && (
            <Button variant="electric" size="lg" asChild className="mt-5">
              <Link href={banner.link}>
                {L("اكتشف المزيد", "Discover more")}
                <ArrowLeft className="h-4 w-4 ltr:rotate-180" />
              </Link>
            </Button>
          )}

          {/* trust row */}
          <ul className="mt-6 flex w-full gap-x-6 gap-y-2.5 border-t border-ink-foreground/10 pt-4 max-sm:overflow-x-auto sm:mt-9 sm:flex-wrap sm:justify-center sm:pt-5 scrollbar-hide">
            {trust.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[13px] font-medium text-ink-foreground/75"
              >
                <Icon className="h-4 w-4 shrink-0 text-electric" />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
