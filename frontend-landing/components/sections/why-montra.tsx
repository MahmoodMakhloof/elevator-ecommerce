"use client";

import { motion } from "framer-motion";
import { CheckCircle, Award, Users, Zap, Star } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import {
  MarketingSection,
  MarketingHeading,
  AmbientGlow,
  revealContainer,
  revealItem,
} from "./_marketing-kit";

export function WhyMontraSection() {
  const { t } = useI18n();

  const reasons = [
    {
      icon: Award,
      title: t.whyUs.experience.title,
      desc: t.whyUs.experience.description,
    },
    {
      icon: Zap,
      title: t.whyUs.speed.title,
      desc: t.whyUs.speed.description,
    },
    {
      icon: Users,
      title: t.whyUs.support.title,
      desc: t.whyUs.support.description,
    },
    {
      icon: CheckCircle,
      title: t.whyUs.quality.title,
      desc: t.whyUs.quality.description,
    },
  ];

  // Trust stat band — credible metrics, already-localized labels
  const stats = [
    { value: "+100", label: t.hero.stats.projects },
    { value: "+45", label: t.hero.stats.engineering },
    { value: "+50", label: t.hero.stats.clients },
    { value: "24/7", label: t.hero.stats.support },
  ];

  return (
    <MarketingSection id="why-us" tone="surface">
      <AmbientGlow />

      <div className="container-custom relative z-10">
        <MarketingHeading
          eyebrow={t.whyUs.badge}
          eyebrowIcon={Star}
          title={t.whyUs.title}
          highlight={t.whyUs.titleHighlight}
          description={t.whyUs.description}
          className="mb-14"
        />

        <motion.div
          variants={revealContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="grid gap-6 md:grid-cols-2 lg:grid-cols-4"
        >
          {reasons.map((reason, idx) => {
            const Icon = reason.icon;
            return (
              <motion.div
                key={idx}
                variants={revealItem}
                className="hover-lift group flex h-full flex-col rounded-lg border border-border bg-card p-6 shadow-sm"
              >
                <div className="mb-6 flex size-12 items-center justify-center rounded-md border border-electric/20 bg-electric/10 text-electric transition-colors duration-300 group-hover:bg-electric group-hover:text-electric-foreground">
                  <Icon className="size-6" />
                </div>
                <h3 className="mb-3 text-lg font-semibold tracking-tight text-card-foreground">
                  {reason.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {reason.desc}
                </p>
              </motion.div>
            );
          })}
        </motion.div>

        {/* Stat band — engineered ink panel with blueprint motif */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="relative mt-14 overflow-hidden rounded-xl bg-ink p-8 text-ink-foreground shadow-lg md:p-10"
        >
          <div aria-hidden className="blueprint-grid absolute inset-0 opacity-50" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_-20%,hsl(var(--electric)/0.18),transparent_55%)]" />
          <div className="relative grid grid-cols-2 gap-8 lg:grid-cols-4">
            {stats.map((stat, idx) => (
              <div
                key={idx}
                className="flex flex-col items-center text-center lg:items-start lg:text-start"
              >
                <div className="text-3xl font-bold tracking-tight text-ink-foreground md:text-4xl">
                  {stat.value}
                </div>
                <div className="mt-1 text-xs font-semibold uppercase tracking-wider text-ink-foreground/60">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </MarketingSection>
  );
}
