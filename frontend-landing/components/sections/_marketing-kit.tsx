"use client";

/**
 * Page-local marketing primitives for the Montra landing sections.
 * Presentation only — no data, no business logic. Token-driven, RTL-safe.
 * Shared across the marketing sections (hero, services, why-montra,
 * lift-types, items, portfolio, testimonials, blog, cta).
 */

import * as React from "react";
import { motion, type Variants } from "framer-motion";
import { cn } from "@/lib/utils";

/* ----------------------------------------------------------------------------
 * Motion variants — disciplined entrance per the contract
 * (initial opacity/y -> whileInView, easeOut, light stagger)
 * -------------------------------------------------------------------------- */
export const revealContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06, delayChildren: 0.04 },
  },
};

export const revealItem: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
  },
};

/* ----------------------------------------------------------------------------
 * Section shell — consistent rhythm + optional surface tone
 * -------------------------------------------------------------------------- */
type Tone = "background" | "surface" | "ink";

const toneClass: Record<Tone, string> = {
  background: "bg-background text-foreground",
  surface: "bg-surface text-foreground",
  ink: "bg-ink text-ink-foreground",
};

export function MarketingSection({
  id,
  tone = "background",
  className,
  children,
}: {
  id?: string;
  tone?: Tone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(
        "relative overflow-hidden py-16 md:py-20 lg:py-24",
        toneClass[tone],
        className
      )}
    >
      {children}
    </section>
  );
}

/* ----------------------------------------------------------------------------
 * Eyebrow chip — tonal label that adapts to ink panels
 * -------------------------------------------------------------------------- */
export function Eyebrow({
  icon: Icon,
  children,
  onInk = false,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  onInk?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.14em]",
        onInk
          ? "border-electric/30 bg-electric/10 text-electric"
          : "border-electric/20 bg-electric/10 text-electric",
        className
      )}
    >
      {Icon ? <Icon className="size-3.5" /> : null}
      {children}
    </span>
  );
}

/* ----------------------------------------------------------------------------
 * Section heading block — eyebrow -> h2 -> muted description
 * Receives already-translated strings. Highlight word uses --electric.
 * -------------------------------------------------------------------------- */
export function MarketingHeading({
  eyebrow,
  eyebrowIcon,
  title,
  highlight,
  titleSuffix,
  description,
  align = "center",
  onInk = false,
  className,
}: {
  eyebrow?: React.ReactNode;
  eyebrowIcon?: React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  highlight?: React.ReactNode;
  titleSuffix?: React.ReactNode;
  description?: React.ReactNode;
  align?: "center" | "start";
  onInk?: boolean;
  className?: string;
}) {
  return (
    <motion.div
      variants={revealContainer}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.3 }}
      className={cn(
        "flex flex-col gap-4",
        align === "center" ? "mx-auto max-w-3xl items-center text-center" : "items-start text-start",
        className
      )}
    >
      {eyebrow ? (
        <motion.div variants={revealItem}>
          <Eyebrow icon={eyebrowIcon} onInk={onInk}>
            {eyebrow}
          </Eyebrow>
        </motion.div>
      ) : null}
      <motion.h2
        variants={revealItem}
        className={cn(
          "text-3xl font-bold tracking-tight md:text-4xl lg:text-[2.75rem] lg:leading-[1.1]",
          onInk ? "text-ink-foreground" : "text-foreground"
        )}
      >
        {title}
        {highlight ? (
          <>
            {" "}
            <span className="text-electric">{highlight}</span>
          </>
        ) : null}
        {titleSuffix ? <> {titleSuffix}</> : null}
      </motion.h2>
      {description ? (
        <motion.p
          variants={revealItem}
          className={cn(
            "max-w-2xl text-base leading-relaxed md:text-lg",
            onInk ? "text-ink-foreground/70" : "text-muted-foreground"
          )}
        >
          {description}
        </motion.p>
      ) : null}
    </motion.div>
  );
}

/* ----------------------------------------------------------------------------
 * Soft ambient glows — restrained, token-tinted (no neon spam)
 * -------------------------------------------------------------------------- */
export function AmbientGlow({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
    >
      <div className="absolute -top-32 end-[-10%] h-[420px] w-[420px] rounded-full bg-electric/10 blur-[120px]" />
      <div className="absolute -bottom-40 start-[-10%] h-[420px] w-[420px] rounded-full bg-primary/10 blur-[120px]" />
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * Skeleton block — token-aware shimmer (uses .skeleton utility)
 * -------------------------------------------------------------------------- */
export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-md", className)} />;
}
