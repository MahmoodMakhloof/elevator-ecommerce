"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useI18n } from "@/lib/i18n";

/**
 * The brand side of the sign-in screen.
 *
 * Signature: a hairline blueprint of a hoistway. The parts Montra supplies are
 * marked on the drawing, and the marker walks the assembly one component at a
 * time so a procurement engineer sees the coverage rather than reading a claim.
 */

type Part = {
  /** hotspot position in the SVG viewBox */
  x: number;
  y: number;
  /** which side the legend reads from — keeps the callout off the drawing */
  name: string;
  spec: string;
};

const CYCLE = 2600; // ms per component

function useParts(): Part[] {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return [
    {
      x: 130,
      y: 40,
      name: L("ماكينة الجر والسِيَر", "Traction machine & sheave"),
      spec: L("جيرليس وبجير · 320–1600 كجم", "Gearless and geared · 320–1600 kg"),
    },
    {
      x: 239,
      y: 50,
      name: L("لوحات التحكم والإنفرتر", "Controllers & inverter drives"),
      spec: L("لوحات كاملة وكروت بديلة", "Complete panels and board-level spares"),
    },
    {
      x: 130,
      y: 152,
      name: L("مشغّلات الأبواب والأقفال", "Door operators & locks"),
      spec: L("فيرماتور، سيلكوم، أوتوماتيك ونصف", "Fermator, Selcom, automatic and semi"),
    },
    {
      x: 187,
      y: 118,
      name: L("أجهزة الأمان والثقل الموازن", "Safety gears & counterweight"),
      spec: L("قواعد أمان، جفرنر، مصدات", "Safety gear, governor, buffers"),
    },
    {
      x: 72,
      y: 300,
      name: L("قضبان التوجيه والأحذية", "Guide rails & shoes"),
      spec: L("T-profile، أحذية انزلاق وبكرات", "T-profile, sliding shoes and rollers"),
    },
    {
      x: 152,
      y: 212,
      name: L("أزرار الكبينة والتشطيبات", "Car fixtures & cabin finishes"),
      spec: L("لوحات أوامر، شاشات، ستانلس", "COP/LOP, displays, stainless panels"),
    },
  ];
}

/* ── The drawing ───────────────────────────────────────────────────────── */

function HoistwayBlueprint({
  parts,
  active,
  reduceMotion,
}: {
  parts: Part[];
  active: number;
  reduceMotion: boolean | null;
}) {
  const line = "stroke-current opacity-45";

  return (
    <svg
      viewBox="0 0 280 430"
      role="img"
      aria-label="Elevator hoistway schematic"
      className="h-full w-full text-ink-foreground"
      fill="none"
      strokeWidth="1"
      vectorEffect="non-scaling-stroke"
    >
      {/* machine room */}
      <rect x="46" y="12" width="176" height="60" className={line} />
      <circle cx="130" cy="42" r="18" className={line} />
      <circle cx="130" cy="42" r="6" className={line} />

      {/* controller cabinet */}
      <rect x="228" y="22" width="30" height="58" className={line} />
      <path d="M234 34h18M234 42h18M234 50h12" className={line} />

      {/* hoistway walls */}
      <path d="M60 72V412M200 72V412" className={line} />

      {/* guide rails */}
      <path d="M70 80V400M74 80V400M186 80V400M190 80V400" className={line} />

      {/* ropes */}
      <path d="M112 58v96M148 58v96M187 58v52" className={line} />

      {/* counterweight */}
      <rect x="178" y="110" width="18" height="46" className={line} />
      <path d="M178 122h18M178 134h18M178 146h18" className={line} />

      {/* landing doors */}
      <path
        d="M46 104h14M46 138h14M46 268h14M46 302h14M46 356h14M46 390h14"
        className={line}
      />

      {/* the car — drifts slowly so the drawing breathes */}
      <motion.g
        animate={reduceMotion ? undefined : { y: [0, -26, 0] }}
        transition={{ duration: 14, ease: "easeInOut", repeat: Infinity }}
      >
        <rect x="88" y="152" width="84" height="104" className={line} />
        <rect x="94" y="160" width="72" height="88" className={line} />
        {/* car doors */}
        <path d="M130 160v88M112 160v88M148 160v88" className={line} />
        {/* car fixtures */}
        <path d="M150 200h8M150 208h8M150 216h8" className={line} />
        {/* sling */}
        <path d="M88 152h84M88 256h84" className={line} />
      </motion.g>

      {/* pit and buffers */}
      <path d="M46 412h214" className={line} />
      <path
        d="M108 386v26M112 386v26M148 386v26M152 386v26"
        className={line}
      />

      {/* markers */}
      {parts.map((p, i) => {
        const isActive = i === active;
        return (
          <g key={p.name}>
            {isActive && !reduceMotion && (
              <motion.circle
                cx={p.x}
                cy={p.y}
                r="4"
                className="fill-electric"
                initial={{ r: 4, opacity: 0.5 }}
                animate={{ r: 20, opacity: 0 }}
                transition={{ duration: 1.8, repeat: Infinity }}
              />
            )}
            <circle
              cx={p.x}
              cy={p.y}
              r="4.5"
              className={
                isActive
                  ? "fill-electric stroke-electric"
                  : "fill-none stroke-current opacity-30"
              }
            />
          </g>
        );
      })}
    </svg>
  );
}

/* ── Desktop brand panel ───────────────────────────────────────────────── */

export function BusinessShowcase() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const reduceMotion = useReducedMotion();
  const parts = useParts();
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const id = setInterval(() => setActive((i) => (i + 1) % parts.length), CYCLE);
    return () => clearInterval(id);
  }, [reduceMotion, parts.length]);

  const assurances = [
    L("مطابقة بالموديل ورقم القطعة", "Matched by model and part number"),
    L("فحص قبل الشحن وتوثيق بالصور", "Inspected and photo-documented before shipping"),
    L("فاتورة ضريبية وضمان استبدال", "Tax invoice and replacement warranty"),
  ];

  return (
    <div className="relative hidden overflow-hidden border-e border-border bg-ink text-ink-foreground lg:flex lg:flex-col lg:justify-center lg:gap-8 lg:px-12 lg:py-10 xl:px-14">
      <div className="bg-engineered-grid pointer-events-none absolute inset-0" />
      <div
        className="pointer-events-none absolute -top-32 size-[30rem] rounded-full bg-electric/15 blur-3xl ltr:-right-32 rtl:-left-32"
        aria-hidden
      />

      <div className="relative mx-auto w-full max-w-[36rem] space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-electric/80">
          {L("توريد قطع غيار المصاعد", "Elevator parts supply")}
        </p>
        <h2 className="text-[1.75rem] font-bold leading-[1.2] tracking-tight xl:text-[2.1rem]">
          {L(
            "من ماكينة الجر إلى أزرار الكبينة.",
            "From the traction machine to the car buttons.",
          )}
        </h2>
        <p className="text-sm leading-relaxed text-ink-foreground/70">
          {L(
            "منترا تجمع موردي قطع الغيار المعتمدين في مكان واحد، فتصل شركات الصيانة والمقاولين إلى القطعة الصحيحة بسعر معلن ومهلة توريد واضحة.",
            "Montra brings vetted parts suppliers into one place, so maintenance companies and contractors reach the right component at a stated price with a clear lead time.",
          )}
        </p>
      </div>

      {/* Blueprint + the component the marker is on */}
      <div className="relative mx-auto grid w-full max-w-[36rem] grid-cols-[minmax(0,200px)_1fr] items-center gap-8">
        <div className="h-[290px] xl:h-[330px]">
          <HoistwayBlueprint
            parts={parts}
            active={active}
            reduceMotion={reduceMotion}
          />
        </div>

        <ul className="border-s border-ink-foreground/12">
          {parts.map((p, i) => {
            const isActive = reduceMotion || i === active;
            return (
              <li
                key={p.name}
                className={`relative -ms-px border-s-2 py-2 ps-4 transition-colors duration-500 ${
                  isActive ? "border-electric" : "border-transparent"
                }`}
              >
                <p
                  className={`text-sm font-semibold leading-snug transition-colors duration-500 ${
                    isActive ? "text-ink-foreground" : "text-ink-foreground/45"
                  }`}
                >
                  {p.name}
                </p>
                <motion.div
                  className="overflow-hidden"
                  initial={false}
                  animate={{
                    height: isActive ? "auto" : 0,
                    opacity: isActive ? 1 : 0,
                  }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                >
                  <span className="block pt-0.5 text-xs leading-snug text-ink-foreground/60">
                    {p.spec}
                  </span>
                </motion.div>
              </li>
            );
          })}
        </ul>
      </div>

      <ul className="relative mx-auto flex w-full max-w-[36rem] flex-wrap gap-x-6 gap-y-2 border-t border-ink-foreground/10 pt-5 text-xs text-ink-foreground/65">
        {assurances.map((a) => (
          <li key={a} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-1.5 rounded-full bg-electric/70"
            />
            {a}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Mobile summary, shown under the form ──────────────────────────────── */

export function BusinessSummaryMobile() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const reduceMotion = useReducedMotion();
  const parts = useParts();

  return (
    <section className="mt-10 lg:hidden">
      <div className="rounded-lg border border-border bg-ink p-6 text-ink-foreground">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-electric/80">
          {L("توريد قطع غيار المصاعد", "Elevator parts supply")}
        </p>
        <h2 className="mt-2 text-xl font-bold leading-snug tracking-tight">
          {L(
            "من ماكينة الجر إلى أزرار الكبينة.",
            "From the traction machine to the car buttons.",
          )}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-foreground/70">
          {L(
            "موردون معتمدون في مكان واحد، بسعر معلن ومهلة توريد واضحة.",
            "Vetted suppliers in one place, at a stated price with a clear lead time.",
          )}
        </p>

        <ul className="mt-5 space-y-2.5">
          {parts.map((p, i) => (
            <motion.li
              key={p.name}
              className="flex items-start gap-2.5"
              initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: reduceMotion ? 0 : i * 0.06 }}
            >
              <span
                aria-hidden
                className="mt-1.5 size-1.5 shrink-0 rounded-full bg-electric"
              />
              <div>
                <p className="text-sm font-semibold leading-snug">{p.name}</p>
                <p className="text-xs leading-snug text-ink-foreground/60">
                  {p.spec}
                </p>
              </div>
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}
