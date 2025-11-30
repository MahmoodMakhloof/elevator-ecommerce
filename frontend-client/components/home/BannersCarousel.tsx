"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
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
    <div className="relative w-full overflow-hidden rounded-2xl border border-border/70 bg-black text-white shadow-lg">
      <div className="relative h-[280px] w-full md:h-[320px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentBanner.id}
            initial={{ opacity: 0, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.7 }}
            className="absolute inset-0"
          >
            <img
              src={currentBanner.image}
              alt={currentBanner.title}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent" />
          </motion.div>
        </AnimatePresence>

        <div className="absolute left-0 top-0 flex h-full w-full flex-col justify-center gap-3 px-6 py-8 text-white md:px-12">
          <p className="text-xs uppercase tracking-[0.3em] text-white/70">
            Premium Suppliers
          </p>
          <h2 className="text-2xl font-semibold md:text-4xl">
            {currentBanner.title}
          </h2>
          {currentBanner.description && (
            <p className="max-w-lg text-sm text-white/80 md:text-base">
              {currentBanner.description}
            </p>
          )}
          {currentBanner.link && (
            <Button
              variant="secondary"
              asChild
              className="w-fit rounded-full bg-white/90 text-gray-900 hover:bg-white"
            >
              <Link href={currentBanner.link}>Discover supplier</Link>
            </Button>
          )}
        </div>

        {banners.length > 1 && (
          <>
            <button
              className="absolute left-4 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-white/20 text-white backdrop-blur hover:bg-white/40"
              aria-label="Previous banner"
              onClick={() =>
                goTo((current - 1 + banners.length) % banners.length)
              }
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              className="absolute right-4 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-white/20 text-white backdrop-blur hover:bg-white/40"
              aria-label="Next banner"
              onClick={() => goTo((current + 1) % banners.length)}
            >
              <ChevronRight className="h-5 w-5" />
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
                current === idx ? "w-8 bg-white" : "w-3 bg-white/40"
              )}
              aria-label={`Go to slide ${idx + 1}`}
              onClick={() => goTo(idx)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
