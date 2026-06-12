"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface Banner {
  id: string;
  title: string;
  description?: string;
  image: string;
  link?: string;
  titleAr?: string;
  descriptionAr?: string;
}

interface BannersCarouselProps {
  banners: Banner[];
}

export function BannersCarousel({ banners }: BannersCarouselProps) {
  const { locale } = useI18n();
  const [current, setCurrent] = useState(0);
  const [isPlaying, setPlaying] = useState(true);

  useEffect(() => {
    if (!isPlaying || banners.length <= 1) return;
    const interval = setInterval(() => {
      setCurrent((prev) => (prev + 1) % banners.length);
    }, 6000);

    return () => clearInterval(interval);
  }, [isPlaying, banners.length]);

  if (banners.length === 0) return null;

  const goTo = (idx: number) => {
    setCurrent(idx);
    setPlaying(false);
    setTimeout(() => setPlaying(true), 7000);
  };

  const currentBanner = banners[current];

  return (
    <div className="group/carousel relative w-full overflow-hidden rounded-xl border border-border bg-scrim text-scrim-foreground shadow-lg">
      <div className="relative h-[300px] w-full md:h-[380px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentBanner.id}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            className="absolute inset-0"
          >
            <img
              src={currentBanner.image}
              alt={currentBanner.title}
              className="absolute inset-0 h-full w-full object-cover"
            />
            {/* Token-driven scrim: ink wash that reads in both themes */}
            <div className="absolute inset-0 bg-gradient-to-r from-scrim/95 via-scrim/70 to-scrim/10 rtl:bg-gradient-to-l" />
            <div className="absolute inset-0 bg-gradient-to-t from-scrim/60 via-transparent to-transparent" />
          </motion.div>
        </AnimatePresence>

        {/* blueprint motif for depth */}
        <div className="pointer-events-none absolute inset-0 blueprint-grid opacity-40" />

        <div className="relative z-10 flex h-full flex-col justify-center gap-3.5 px-6 py-8 md:px-12">
          <Badge
            variant="outline"
            className="w-fit border-scrim-foreground/25 bg-scrim-foreground/10 text-scrim-foreground backdrop-blur-sm"
          >
            <Sparkles className="h-3 w-3" />
            {locale === "ar" ? "موردون مميزون" : "Premium Suppliers"}
          </Badge>

          <h2 className="max-w-xl text-2xl font-bold leading-tight tracking-tight md:text-4xl">
            {currentBanner.title}
          </h2>

          {currentBanner.description && (
            <p className="max-w-lg text-sm leading-relaxed text-scrim-foreground/75 md:text-base">
              {currentBanner.description}
            </p>
          )}

          {currentBanner.link && (
            <Button variant="electric" asChild className="mt-2 w-fit">
              <Link href={currentBanner.link}>
                {locale === "ar" ? "اكتشف المورد" : "Discover supplier"}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </Button>
          )}
        </div>

        {banners.length > 1 && (
          <>
            <button
              className="absolute top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-scrim-foreground/25 bg-scrim-foreground/10 text-scrim-foreground backdrop-blur transition-all hover:bg-scrim-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-scrim start-4"
              aria-label={locale === "ar" ? "السابق" : "Previous banner"}
              onClick={() =>
                goTo((current - 1 + banners.length) % banners.length)
              }
            >
              <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
            </button>
            <button
              className="absolute top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-scrim-foreground/25 bg-scrim-foreground/10 text-scrim-foreground backdrop-blur transition-all hover:bg-scrim-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-scrim end-4"
              aria-label={locale === "ar" ? "التالي" : "Next banner"}
              onClick={() => goTo((current + 1) % banners.length)}
            >
              <ChevronRight className="h-5 w-5 rtl:rotate-180" />
            </button>
          </>
        )}
      </div>

      {banners.length > 1 && (
        <div className="flex items-center justify-center gap-2 border-t border-scrim-foreground/10 bg-scrim/60 px-6 py-4 backdrop-blur-sm">
          {banners.map((banner, idx) => (
            <button
              key={banner.id}
              className={cn(
                "h-2 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-scrim",
                current === idx
                  ? "w-8 bg-electric"
                  : "w-3 bg-scrim-foreground/35 hover:bg-scrim-foreground/60"
              )}
              aria-label={`${locale === "ar" ? "انتقل إلى الشريحة" : "Go to slide"} ${idx + 1}`}
              onClick={() => goTo(idx)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
