"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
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
    <div className="relative w-full overflow-hidden rounded-xl border border-border bg-foreground text-background shadow-md">
      <div className="relative h-[280px] w-full md:h-[340px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentBanner.id}
            initial={{ opacity: 0, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            className="absolute inset-0"
          >
            <img
              src={currentBanner.image}
              alt={currentBanner.title}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent rtl:bg-gradient-to-l" />
          </motion.div>
        </AnimatePresence>

        <div className="absolute inset-0 flex flex-col justify-center gap-3 px-6 py-8 text-white md:px-12">
          <p className="text-xs font-medium uppercase tracking-[0.3em] text-white/70">
            {locale === "ar" ? "موردون مميزون" : "Premium Suppliers"}
          </p>
          <h2 className="max-w-xl text-2xl font-semibold tracking-tight md:text-4xl">
            {currentBanner.title}
          </h2>
          {currentBanner.description && (
            <p className="max-w-lg text-sm leading-relaxed text-white/80 md:text-base">
              {currentBanner.description}
            </p>
          )}
          {currentBanner.link && (
            <Button
              variant="secondary"
              asChild
              className="mt-1 w-fit bg-white text-foreground hover:bg-white/90"
            >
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
              className="absolute top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur transition-colors hover:bg-white/30 start-4"
              aria-label={locale === "ar" ? "السابق" : "Previous banner"}
              onClick={() =>
                goTo((current - 1 + banners.length) % banners.length)
              }
            >
              <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
            </button>
            <button
              className="absolute top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur transition-colors hover:bg-white/30 end-4"
              aria-label={locale === "ar" ? "التالي" : "Next banner"}
              onClick={() => goTo((current + 1) % banners.length)}
            >
              <ChevronRight className="h-5 w-5 rtl:rotate-180" />
            </button>
          </>
        )}
      </div>

      {banners.length > 1 && (
        <div className="flex items-center justify-center gap-2 border-t border-white/10 bg-black/40 px-6 py-4">
          {banners.map((banner, idx) => (
            <button
              key={banner.id}
              className={cn(
                "h-2 rounded-full transition-all",
                current === idx ? "w-8 bg-white" : "w-3 bg-white/40 hover:bg-white/60"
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
