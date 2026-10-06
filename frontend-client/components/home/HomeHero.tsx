"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Headset,
  Search,
  ShieldCheck,
  Truck,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MontraMarkMono } from "@/components/brand/MontraLogo";
import { useI18n } from "@/lib/i18n";
import { useHeroSearchStore } from "@/lib/store/heroSearch.store";
import { cn } from "@/lib/utils";
import { HERO_SERVICES, resolveHeroServices } from "./heroServices";

export interface HeroBanner {
  id: string;
  title: string;
  titleAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  eyebrow?: string | null;
  eyebrowAr?: string | null;
  image?: string | null;
  link?: string | null;
  services?: unknown;
}

const AUTOPLAY_MS = 6000;

/** Common searches, straight to results. Bilingual, routes only. */
const POPULAR_SEARCHES: { ar: string; en: string; q: string }[] = [
  { ar: "موتور", en: "Motor", q: "موتور" },
  { ar: "حبال جر", en: "Ropes", q: "حبال" },
  { ar: "أبواب", en: "Doors", q: "باب" },
  { ar: "لوحة تحكم", en: "Controller", q: "لوحة" },
  { ar: "فرامل", en: "Brakes", q: "فرامل" },
];

/**
 * Home hero: an asymmetric split on the ink surface.
 *
 * Start column — the pitch and the search: eyebrow, headline, description,
 * a large search box, popular-search chips, and a quiet trust row. The
 * search box sits outside the sliding text so it never moves or loses the
 * typed query (shared with the header via the hero-search store).
 *
 * End column (desktop) — the slide's service cards, stacked large. On
 * phones the services collapse to a compact tile row under the search.
 *
 * Admin banners rotate as slides; an image slide swaps the ink surface for
 * the photo under the fixed scrim. With no banners there is one built-in
 * slide.
 */
export function HomeHero({ banners }: { banners: HeroBanner[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const slides: HeroBanner[] =
    banners.length > 0
      ? banners
      : [
          {
            id: "default",
            title: "Every elevator part. One marketplace.",
            titleAr: "كل قطع غيار المصاعد، في مكان واحد",
            description:
              "Genuine parts, new installations, and maintenance by certified engineers — with clear prices and delivery across Egypt.",
            descriptionAr:
              "قطع غيار أصلية، تركيب أسانسيرات جديدة، وصيانة بمهندسين معتمدين — بأسعار واضحة وتوصيل لكل المحافظات.",
            eyebrow: t.home.hero.badge,
            eyebrowAr: t.home.hero.badge,
            services: null,
          },
        ];

  const [current, setCurrent] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [manualPause, setManualPause] = useState(false);
  const paused = hovered || searchFocused || manualPause;

  const { query, setQuery } = useHeroSearchStore();
  const resumeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const id = setInterval(() => setCurrent((c) => (c + 1) % slides.length), AUTOPLAY_MS);
    return () => clearInterval(id);
  }, [paused, slides.length]);

  useEffect(() => () => clearTimeout(resumeTimer.current), []);

  const goTo = (idx: number) => {
    setCurrent(idx);
    setManualPause(true);
    clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => setManualPause(false), AUTOPLAY_MS + 1000);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/items?search=${encodeURIComponent(q)}` : "/items");
  };

  const slide = slides[Math.min(current, slides.length - 1)];
  const pick = (en?: string | null, ar?: string | null) =>
    (locale === "ar" && ar ? ar : en) || undefined;
  const title = pick(slide.title, slide.titleAr) ?? "";
  const description = pick(slide.description, slide.descriptionAr);
  const eyebrow = pick(slide.eyebrow, slide.eyebrowAr);
  const services = resolveHeroServices(slide.services);

  const trust = [
    { icon: ShieldCheck, label: L("قطع أصلية ومضمونة", "Genuine, guaranteed parts") },
    { icon: Truck, label: L("توصيل لكل محافظات مصر", "Delivery across Egypt") },
    { icon: Headset, label: L("دعم مهندسين متخصصين", "Specialist engineer support") },
  ];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={L("الواجهة الرئيسية", "Home hero")}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        // Phones: the hero leaves the fold visible — at most 70% of the
        // viewport, with everything inside sized to fit rather than clipped.
        "group/hero relative overflow-hidden bg-ink text-ink-foreground max-sm:max-h-[70dvh]",
        // Image slides sit under a dark scrim in both themes, so the text
        // tokens flip to the scrim's light foreground.
        slide.image && "[--ink-foreground:var(--scrim-foreground)]",
      )}
    >
      {/* background: slide image under a fixed scrim, or the ink surface */}
      <AnimatePresence initial={false}>
        {slide.image ? (
          <motion.div
            key={slide.id}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            className="absolute inset-0"
          >
            <img src={slide.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-scrim/70" />
            <div className="absolute inset-0 bg-gradient-to-t from-scrim/90 via-scrim/30 to-scrim/50" />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <div className="pointer-events-none absolute inset-0 blueprint-grid opacity-40" />
      {!slide.image && (
        <>
          <div className="pointer-events-none absolute -top-32 h-[28rem] w-[28rem] rounded-full bg-electric/20 blur-3xl start-[-6rem]" />
          <div className="pointer-events-none absolute bottom-[-10rem] h-[26rem] w-[26rem] rounded-full bg-primary/25 blur-3xl end-[-6rem]" />
          {/* brand watermark behind the services column */}
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-16 hidden text-ink-foreground opacity-[0.04] end-[-4rem] lg:block"
          >
            <MontraMarkMono className="h-[26rem] w-auto" />
          </span>
        </>
      )}

      <div className="container relative z-10 mx-auto px-4 py-6 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
        <div className="grid items-center gap-5 sm:gap-8 lg:grid-cols-12 lg:gap-10">
          {/* ── the pitch + search ─────────────────────────────────── */}
          <div className="min-w-0 text-start lg:col-span-7">
            {/* slide text — min-height keeps the search from jumping between slides */}
            <div className="flex min-h-[7rem] flex-col justify-end sm:min-h-[12rem] lg:min-h-[13.5rem]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={slide.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                >
                  {eyebrow && (
                    <Badge
                      variant="outline"
                      className="mb-3 border-ink-foreground/20 bg-ink-foreground/10 text-ink-foreground backdrop-blur-sm sm:mb-4"
                    >
                      <Zap className="h-3 w-3 text-electric" />
                      {eyebrow}
                    </Badge>
                  )}
                  <h1 className="line-clamp-2 text-balance text-2xl font-bold leading-[1.18] tracking-tight sm:text-4xl sm:leading-[1.12] lg:text-5xl">
                    {title}
                  </h1>
                  {description && (
                    <p className="mt-2 line-clamp-2 max-w-xl text-[13px] leading-relaxed text-ink-foreground/75 sm:mt-4 sm:text-base lg:text-lg">
                      {description}
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* fixed search — shares its query with the header box */}
            <form
              onSubmit={handleSearch}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              role="search"
              className="relative mt-4 flex h-11 max-w-xl items-stretch overflow-hidden rounded-lg bg-card shadow-lg ring-1 ring-ink-foreground/10 transition-shadow focus-within:ring-2 focus-within:ring-electric sm:mt-7 sm:h-[3.25rem]"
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
                className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground ps-12 pe-3 [&::-webkit-search-cancel-button]:hidden"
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
            <div className="mt-3 flex items-center gap-x-2 gap-y-2 text-[13px] max-sm:overflow-x-auto max-sm:pb-1 sm:mt-3.5 sm:flex-wrap scrollbar-hide">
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

            {/* trust row */}
            <ul className="mt-4 flex gap-x-5 gap-y-2.5 border-t border-ink-foreground/10 pt-3 max-sm:overflow-x-auto sm:mt-9 sm:flex-wrap sm:gap-x-6 sm:pt-5 scrollbar-hide">
              {trust.map(({ icon: Icon, label }) => (
                <li key={label} className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[13px] font-medium text-ink-foreground/75">
                  <Icon className="h-4 w-4 shrink-0 text-electric" />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          {/* ── the slide's services ───────────────────────────────── */}
          <div className="min-w-0 lg:col-span-5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={slide.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: "easeOut", delay: 0.05 }}
              >
                {services.length > 0 && (
                  <>
                    {/* phones / tablets: compact tiles in one row */}
                    <div className="flex gap-2 lg:hidden">
                      {services.map((key) => {
                        const service = HERO_SERVICES[key];
                        const Icon = service.icon;
                        return (
                          <Link
                            key={key}
                            href={service.href}
                            className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg border border-ink-foreground/12 bg-ink-foreground/[0.06] px-1.5 py-2 text-center backdrop-blur-sm transition-colors hover:border-electric/50 hover:bg-ink-foreground/10"
                          >
                            <Icon className="h-5 w-5 text-electric" />
                            <span className="w-full truncate text-xs font-semibold text-ink-foreground">
                              {service.title[locale === "ar" ? "ar" : "en"]}
                            </span>
                            <span className="line-clamp-2 w-full text-[11px] leading-snug text-ink-foreground/65">
                              {service.desc[locale === "ar" ? "ar" : "en"]}
                            </span>
                          </Link>
                        );
                      })}
                    </div>

                    {/* desktop: full cards, stacked */}
                    <div className="hidden flex-col gap-3 lg:flex">
                      {services.map((key) => {
                        const service = HERO_SERVICES[key];
                        const Icon = service.icon;
                        const l = locale === "ar" ? "ar" : "en";
                        return (
                          <Link
                            key={key}
                            href={service.href}
                            className="group/card flex items-center gap-4 rounded-lg border border-ink-foreground/12 bg-ink-foreground/[0.06] p-4 backdrop-blur-sm transition-all duration-200 hover:border-electric/50 hover:bg-ink-foreground/10"
                          >
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-electric/15 text-electric transition-colors group-hover/card:bg-electric group-hover/card:text-electric-foreground">
                              <Icon className="h-5 w-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[15px] font-semibold text-ink-foreground">
                                {service.title[l]}
                              </span>
                              <span className="mt-0.5 block truncate text-[13px] text-ink-foreground/65">
                                {service.desc[l]}
                              </span>
                            </span>
                            <ArrowLeft className="h-4 w-4 shrink-0 text-ink-foreground/40 transition-transform group-hover/card:-translate-x-0.5 group-hover/card:text-electric ltr:rotate-180 ltr:group-hover/card:translate-x-0.5" />
                          </Link>
                        );
                      })}
                    </div>
                  </>
                )}

                {slide.link && (
                  <Button variant="electric" size="lg" asChild className="mt-4 max-lg:w-full">
                    <Link href={slide.link}>
                      {L("اكتشف المزيد", "Discover more")}
                      <ArrowLeft className="h-4 w-4 ltr:rotate-180" />
                    </Link>
                  </Button>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {slides.length > 1 && (
        <>
          <button
            className="absolute top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-scrim-foreground/25 bg-scrim-foreground/10 text-scrim-foreground opacity-0 backdrop-blur transition-all hover:bg-scrim-foreground/25 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/hero:opacity-100 start-4 max-md:hidden"
            aria-label={L("السابق", "Previous banner")}
            onClick={() => goTo((current - 1 + slides.length) % slides.length)}
          >
            <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
          </button>
          <button
            className="absolute top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-scrim-foreground/25 bg-scrim-foreground/10 text-scrim-foreground opacity-0 backdrop-blur transition-all hover:bg-scrim-foreground/25 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/hero:opacity-100 end-4 max-md:hidden"
            aria-label={L("التالي", "Next banner")}
            onClick={() => goTo((current + 1) % slides.length)}
          >
            <ChevronRight className="h-5 w-5 rtl:rotate-180" />
          </button>
          <div className="absolute inset-x-0 bottom-3 z-20 flex items-center justify-center gap-2 sm:bottom-4">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                className={cn(
                  "h-2 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  current === idx
                    ? "w-8 bg-electric"
                    : "w-3 bg-scrim-foreground/40 hover:bg-scrim-foreground/65"
                )}
                aria-label={`${L("انتقل إلى الشريحة", "Go to slide")} ${idx + 1}`}
                aria-current={current === idx}
                onClick={() => goTo(idx)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
