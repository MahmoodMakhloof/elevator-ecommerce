"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { Building2, Package, Search, Wrench, Zap } from "lucide-react";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

/**
 * Home page hero: dark "ink" surface, prominent search, and the three
 * pillars of the platform (supply · installation · maintenance) as entry
 * cards. Kept to one column — no stats grid, no trust strip — so it stays
 * within ~80vh on desktop.
 */
export function HeroSection() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const pillars = [
    {
      href: "/items",
      icon: Package,
      title: L("قطع غيار", "Spare parts"),
      desc: L("تسوق قطع غيار أصلية بأسعار واضحة", "Shop genuine parts at clear prices"),
    },
    {
      href: "/services/installation",
      icon: Building2,
      title: L("تركيب", "Installation"),
      desc: L("احجز معاينة لتركيب أسانسير جديد", "Book a survey for a new installation"),
    },
    {
      href: "/services/maintenance",
      icon: Wrench,
      title: L("صيانة", "Maintenance"),
      desc: L("صيانة دورية أو إصلاح عطل بمهندسين معتمدين", "Scheduled maintenance or repair by certified engineers"),
    },
  ];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    router.push(q ? `/items?search=${encodeURIComponent(q)}` : "/items");
  };

  return (
    <section className="relative overflow-hidden bg-ink text-ink-foreground">
      {/* blueprint motif + tasteful luminosity */}
      <div className="pointer-events-none absolute inset-0 blueprint-grid opacity-60" />
      <div className="pointer-events-none absolute -top-32 h-[28rem] w-[28rem] rounded-full bg-electric/20 blur-3xl start-[-6rem]" />
      <div className="pointer-events-none absolute bottom-[-10rem] h-[26rem] w-[26rem] rounded-full bg-primary/25 blur-3xl end-[-6rem]" />

      <div className="container relative z-10 mx-auto px-4 py-16 sm:px-6 md:py-20 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div {...fadeUp} className="flex justify-center">
            <Badge
              variant="outline"
              className="mb-5 border-ink-foreground/20 bg-ink-foreground/10 text-ink-foreground backdrop-blur-sm"
            >
              <Zap className="h-3 w-3" />
              {t.home.hero.badge}
            </Badge>
          </motion.div>

          <motion.h1
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: 0.05 }}
            className="text-balance text-4xl font-bold leading-[1.08] tracking-tight md:text-5xl lg:text-6xl"
          >
            {L("توريد · تركيب · صيانة", "Supply · Installation · Maintenance")}
          </motion.h1>

          <motion.p
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: 0.1 }}
            className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink-foreground/75 md:text-lg"
          >
            {L(
              "قطع غيار أصلية، تركيب أسانسيرات جديدة، وصيانة بمهندسين معتمدين — كله من مكان واحد.",
              "Genuine parts, new elevator installations, and maintenance by certified engineers — all in one place."
            )}
          </motion.p>

          {/* Prominent search */}
          <motion.form
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: 0.15 }}
            onSubmit={handleSearch}
            className="mx-auto mt-8 flex max-w-xl flex-col gap-2.5 sm:flex-row"
            role="search"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground start-3.5" />
              <Input
                type="search"
                id="home-hero-search"
                name="home-hero-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.items.searchPlaceholder}
                aria-label={t.items.searchPlaceholder}
                className="h-12 ps-11 text-base shadow-md"
              />
            </div>
            <Button type="submit" size="xl" variant="electric" className="shrink-0">
              <Search className="h-5 w-5" />
              {t.common.search}
            </Button>
          </motion.form>

          {/* Pillar cards */}
          <motion.div
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: 0.2 }}
            className="mx-auto mt-6 grid gap-3 sm:grid-cols-3"
          >
            {pillars.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.href}
                  href={card.href}
                  className="group rounded-lg border border-ink-foreground/12 bg-ink-foreground/[0.06] p-4 text-start backdrop-blur-sm transition-colors hover:border-electric/50 hover:bg-ink-foreground/10"
                >
                  <Icon className="h-5 w-5 text-electric" />
                  <p className="mt-2.5 text-sm font-semibold text-ink-foreground">{card.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-foreground/65">{card.desc}</p>
                </Link>
              );
            })}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
