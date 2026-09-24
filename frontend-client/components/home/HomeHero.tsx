"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Search, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

/**
 * Home hero. Admin banners rotate as slides (image, eyebrow, title,
 * description, service cards); the search box sits outside the slides so
 * it never moves or loses what the user typed when a slide changes.
 *
 * The text block has a fixed height (title and description are clamped to
 * two lines each) so the search stays at the same spot on every slide.
 * With no banners it renders one built-in slide on the ink surface.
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
            title: "Supply · Installation · Maintenance",
            titleAr: "توريد · تركيب · صيانة",
            description:
              "Genuine parts, new elevator installations, and maintenance by certified engineers — all in one place.",
            descriptionAr:
              "قطع غيار أصلية، تركيب أسانسيرات جديدة، وصيانة بمهندسين معتمدين — كله من مكان واحد.",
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

  const { query, setQuery, setHeroSearchVisible } = useHeroSearchStore();
  const searchRef = useRef<HTMLFormElement>(null);
  const resumeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const id = setInterval(() => setCurrent((c) => (c + 1) % slides.length), AUTOPLAY_MS);
    return () => clearInterval(id);
  }, [paused, slides.length]);

  useEffect(() => () => clearTimeout(resumeTimer.current), []);

  // Tell the header whether our search is on screen, so it can hide its own.
  // The top margin is the sticky header's height: a box tucked under the
  // header is not "visible" to the user.
  useEffect(() => {
    const el = searchRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setHeroSearchVisible(entry.isIntersecting),
      { rootMargin: "-112px 0px 0px 0px" }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      setHeroSearchVisible(false);
    };
  }, [setHeroSearchVisible]);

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

  return (
    <section
      aria-roledescription="carousel"
      aria-label={L("الواجهة الرئيسية", "Home hero")}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="group/hero relative overflow-hidden bg-ink text-ink-foreground"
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
        </>
      )}

      <div className="container relative z-10 mx-auto px-4 pb-16 pt-12 sm:px-6 md:pb-20 md:pt-16 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          {/* slide text — fixed height so the search below never moves */}
          <div className="flex h-[13rem] flex-col justify-end md:h-[15rem] lg:h-[16.5rem]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={slide.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
              >
                {eyebrow && (
                  <div className="flex justify-center">
                    <Badge
                      variant="outline"
                      className="mb-5 border-ink-foreground/20 bg-ink-foreground/10 text-ink-foreground backdrop-blur-sm"
                    >
                      <Zap className="h-3 w-3" />
                      {eyebrow}
                    </Badge>
                  </div>
                )}
                <h1 className="line-clamp-2 text-balance text-4xl font-bold leading-[1.08] tracking-tight md:text-5xl lg:text-6xl">
                  {title}
                </h1>
                {description && (
                  <p className="mx-auto mt-5 line-clamp-2 max-w-xl text-base leading-relaxed text-ink-foreground/75 md:text-lg">
                    {description}
                  </p>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* fixed search — shared with the header via useHeroSearchStore */}
          <form
            ref={searchRef}
            onSubmit={handleSearch}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            className="mx-auto mt-8 flex max-w-xl flex-col gap-2.5 sm:flex-row"
            role="search"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground start-3.5" />
              <Input
                type="search"
                id="home-hero-search"
                name="home-hero-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.items.searchPlaceholder}
                aria-label={t.items.searchPlaceholder}
                className="h-12 ps-11 text-base shadow-md"
              />
            </div>
            <Button type="submit" size="xl" variant="electric" className="shrink-0">
              <Search className="h-5 w-5" />
              {t.common.search}
            </Button>
          </form>

          {/* per-slide service cards: one swipeable row on phones */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={slide.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: "easeOut", delay: 0.05 }}
            >
              {services.length > 0 && (
                <div className="-mx-4 mt-6 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0 sm:pb-0">
                  {services.map((key) => {
                    const service = HERO_SERVICES[key];
                    const Icon = service.icon;
                    return (
                      <Link
                        key={key}
                        href={service.href}
                        className="group w-[68%] shrink-0 snap-start rounded-lg border border-ink-foreground/12 bg-ink-foreground/[0.06] p-4 text-start backdrop-blur-sm transition-colors hover:border-electric/50 hover:bg-ink-foreground/10 sm:w-auto sm:min-w-[9.5rem] sm:max-w-[14rem] sm:flex-1"
                      >
                        <Icon className="h-5 w-5 text-electric" />
                        <p className="mt-2.5 text-sm font-semibold text-ink-foreground">
                          {service.title[locale === "ar" ? "ar" : "en"]}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-ink-foreground/65">
                          {service.desc[locale === "ar" ? "ar" : "en"]}
                        </p>
                      </Link>
                    );
                  })}
                </div>
              )}

              {slide.link && (
                <Button variant="electric" size="lg" asChild className="mt-6">
                  <Link href={slide.link}>
                    {L("اكتشف المزيد", "Discover more")}
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                  </Link>
                </Button>
              )}
            </motion.div>
          </AnimatePresence>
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
          <div className="absolute inset-x-0 bottom-5 z-20 flex items-center justify-center gap-2">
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
