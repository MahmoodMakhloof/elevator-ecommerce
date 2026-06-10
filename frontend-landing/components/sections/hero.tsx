"use client";

import { useEffect, useState } from "react";
import { getHeroSection } from "@/lib/api";
import Image from "next/image";
import { motion, type Variants } from "framer-motion";
import { ArrowLeft, TrendingUp, Users, Zap, Award } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { Button } from "@/components/ui/button";

interface HeroData {
  slogan: string;
  description?: string;
  bannerImage?: string;
  ctaText?: string;
  ctaUrl?: string;
  isActive?: boolean;
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.09, delayChildren: 0.05 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
  },
};

export function HeroSection() {
  const { t } = useI18n();
  const [hero, setHero] = useState<HeroData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHero = async () => {
      try {
        const data = await getHeroSection();
        setHero(data);
      } catch (error) {
        setHero(null);
      } finally {
        setLoading(false);
      }
    };
    fetchHero();
  }, []);

  const displayHero =
    hero && hero.isActive !== false
      ? hero
      : {
          slogan: t.hero.title,
          description: t.hero.description,
          ctaText: t.hero.ctaMain,
          ctaUrl: "#contact",
        };

  const stats = [
    { value: "+100", label: t.hero.stats.projects, icon: TrendingUp },
    { value: "+45", label: t.hero.stats.engineering, icon: Award },
    { value: "+50", label: t.hero.stats.clients, icon: Users },
    { value: "24/7", label: t.hero.stats.support, icon: Zap },
  ];

  return (
    <section className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink pt-20 text-ink-foreground">
      {/* Blueprint motif + cinematic depth — tasteful, not neon */}
      <div aria-hidden className="absolute inset-0 z-0">
        <div className="blueprint-grid absolute inset-0 opacity-60" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-10%,hsl(var(--electric)/0.18),transparent_60%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_85%,hsl(var(--primary)/0.16),transparent_55%)]" />
      </div>

      {/* Equipment imagery with gradient scrim toward the ink panel */}
      {displayHero.bannerImage && (
        <div aria-hidden className="absolute inset-0 z-0">
          <Image
            src={displayHero.bannerImage}
            alt=""
            fill
            className="object-cover opacity-25"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-b from-ink/70 via-ink/85 to-ink" />
        </div>
      )}

      {/* Loading shimmer for the dynamic copy while branding resolves */}
      {loading && !displayHero.bannerImage && (
        <div
          aria-hidden
          className="absolute inset-0 z-0 bg-[radial-gradient(circle_at_50%_-10%,hsl(var(--electric)/0.10),transparent_60%)]"
        />
      )}

      <div className="container-custom relative z-20 py-20">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="mx-auto max-w-5xl text-center"
        >
          {/* Eyebrow badge */}
          <motion.div variants={itemVariants} className="mb-7 flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-electric/30 bg-electric/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-electric backdrop-blur-sm">
              <span className="flex size-2 rounded-full bg-electric shadow-electric" />
              {t.hero.badge}
            </span>
          </motion.div>

          {/* Value proposition */}
          <motion.h1
            variants={itemVariants}
            className="mb-8 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-ink-foreground md:text-5xl lg:text-6xl"
          >
            {displayHero.slogan}
          </motion.h1>

          <motion.p
            variants={itemVariants}
            className="mx-auto mb-10 max-w-3xl text-lg leading-relaxed text-ink-foreground/75 md:text-xl"
          >
            {displayHero.description}
          </motion.p>

          {/* Dual CTA — Explore the Marketplace / Talk to sales */}
          <motion.div
            variants={itemVariants}
            className="mb-20 flex flex-col items-center justify-center gap-4 sm:flex-row"
          >
            <Button
              asChild
              variant="electric"
              size="xl"
              className="group w-full sm:w-auto"
            >
              <a href={displayHero.ctaUrl}>
                {displayHero.ctaText}
                <ArrowLeft className="size-5 transition-transform group-hover:-translate-x-1 rtl:rotate-180 rtl:group-hover:translate-x-1" />
              </a>
            </Button>
            <Button
              asChild
              size="xl"
              className="w-full border border-ink-foreground/20 bg-ink-foreground/5 text-ink-foreground backdrop-blur-sm hover:bg-ink-foreground/10 hover:border-ink-foreground/30 sm:w-auto"
            >
              <a href="#services">{t.hero.ctaSecondary}</a>
            </Button>
          </motion.div>

          {/* Trust band — glass stat tiles over the ink panel */}
          <motion.div
            variants={containerVariants}
            className="grid grid-cols-2 gap-4 md:gap-5 lg:grid-cols-4"
          >
            {stats.map((stat, index) => (
              <motion.div
                key={index}
                variants={itemVariants}
                className="group flex flex-col items-center rounded-lg border border-ink-foreground/10 bg-ink-foreground/[0.04] p-6 text-center backdrop-blur-md transition-all duration-300 hover:border-electric/40 hover:bg-ink-foreground/[0.07]"
              >
                <div className="mb-4 flex size-12 items-center justify-center rounded-md border border-electric/25 bg-electric/10 text-electric transition-transform duration-300 group-hover:scale-110">
                  <stat.icon className="size-6" />
                </div>
                <div className="mb-1 text-3xl font-bold tracking-tight text-ink-foreground md:text-4xl">
                  {stat.value}
                </div>
                <div className="text-xs font-semibold uppercase leading-tight tracking-wider text-ink-foreground/60">
                  {stat.label}
                </div>
              </motion.div>
            ))}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
