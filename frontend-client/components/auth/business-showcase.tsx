"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, ShieldCheck, Truck } from "lucide-react";
import { TrustRow } from "@/components/ui/trust-row";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * The brand side of the auth screens (desktop only — phones get the form alone).
 *
 * Signature: a hairline blueprint of a hoistway. Each of Montra's services is
 * pinned to the part of the shaft it lives in, and the marker walks through
 * them one at a time so the visitor sees the whole company, not one product.
 */

type Service = {
  /** hotspot position in the SVG viewBox */
  x: number;
  y: number;
  name: string;
  detail: string;
};

const CYCLE = 2600; // ms per service

function useServices(): Service[] {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return [
    {
      x: 72,
      y: 300,
      name: L("تركيب مصاعد جديدة", "New elevator installation"),
      detail: L("من المعاينة للتشغيل بضمان مكتوب", "Survey to handover, with a written warranty"),
    },
    {
      x: 130,
      y: 40,
      name: L("صيانة وعقود شهرية", "Repairs & monthly maintenance"),
      detail: L("فني يوصلك بسرعة، أو عقد يريّحك طول السنة", "A technician on call, or a contract that covers the year"),
    },
    {
      x: 152,
      y: 212,
      name: L("استوديو الكبائن", "Cabin Studio"),
      detail: L("صمّم كابينتك وشوف السعر قبل ما تطلب", "Design your cabin and see the price before you order"),
    },
    {
      x: 239,
      y: 50,
      name: L("قطع غيار أصلية", "Genuine spare parts"),
      detail: L("مطابقة بالموديل ورقم القطعة، بسعر معلن", "Matched by model and part number, at a stated price"),
    },
  ];
}

/* ── The drawing ───────────────────────────────────────────────────────── */

function HoistwayBlueprint({
  services,
  active,
  reduceMotion,
}: {
  services: Service[];
  active: number;
  reduceMotion: boolean | null;
}) {
  const line = "stroke-current opacity-45";

  return (
    <svg
      viewBox="0 0 280 430"
      aria-hidden="true"
      className="h-full w-full text-navy-foreground"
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
      {services.map((s, i) => {
        const isActive = i === active;
        return (
          <g key={s.name}>
            {isActive && !reduceMotion && (
              <motion.circle
                cx={s.x}
                cy={s.y}
                r="4"
                className="fill-primary"
                initial={{ r: 4, opacity: 0.5 }}
                animate={{ r: 20, opacity: 0 }}
                transition={{ duration: 1.8, repeat: Infinity }}
              />
            )}
            <circle
              cx={s.x}
              cy={s.y}
              r="4.5"
              className={
                isActive
                  ? "fill-primary stroke-primary"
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

export function BusinessShowcase({ className }: { className?: string }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const reduceMotion = useReducedMotion();
  const services = useServices();
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const id = setInterval(() => setActive((i) => (i + 1) % services.length), CYCLE);
    return () => clearInterval(id);
  }, [reduceMotion, services.length]);

  return (
    <section
      aria-label={L("مونترا للمصاعد", "Montra Elevators")}
      className={cn(
        "relative hidden overflow-hidden bg-navy text-navy-foreground lg:flex lg:flex-col lg:justify-center lg:gap-10 lg:px-12 lg:py-12 xl:px-16",
        className,
      )}
    >
      <div className="blueprint-grid pointer-events-none absolute inset-0" aria-hidden />

      <div className="relative mx-auto w-full max-w-xl space-y-3">
        <p className="text-caption font-semibold uppercase tracking-widest text-navy-foreground/75">
          {L("مونترا للمصاعد", "Montra Elevators")}
        </p>
        <h2 className="text-h2 font-bold text-navy-foreground">
          {L(
            "كل ما يحتاجه مصعدك، في مكان واحد.",
            "Everything your elevator needs, in one place.",
          )}
        </h2>
        <p className="text-small text-navy-foreground/75">
          {L(
            "من تركيب المصعد الجديد للصيانة الدورية وتصميم الكابينة وقطع الغيار — حساب واحد تتابع منه كل طلباتك ومشاريعك.",
            "From a new installation to routine maintenance, cabin design and spare parts — one account to follow every order and project.",
          )}
        </p>
      </div>

      {/* Blueprint + the service the marker is on */}
      <div className="relative mx-auto grid w-full max-w-xl grid-cols-[minmax(0,180px)_1fr] items-center gap-8 xl:grid-cols-[minmax(0,210px)_1fr]">
        <div className="h-72 xl:h-80">
          <HoistwayBlueprint
            services={services}
            active={active}
            reduceMotion={reduceMotion}
          />
        </div>

        <ul className="border-s border-navy-foreground/15">
          {services.map((s, i) => {
            const isActive = reduceMotion || i === active;
            return (
              <li
                key={s.name}
                className={cn(
                  "relative -ms-px border-s-2 py-2.5 ps-4 transition-colors duration-500",
                  isActive ? "border-primary" : "border-transparent",
                )}
              >
                <p
                  className={cn(
                    "text-small font-semibold transition-colors duration-500",
                    isActive ? "text-navy-foreground" : "text-navy-foreground/60",
                  )}
                >
                  {s.name}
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
                  <span className="block pt-0.5 text-caption text-navy-foreground/75">
                    {s.detail}
                  </span>
                </motion.div>
              </li>
            );
          })}
        </ul>
      </div>

      <TrustRow
        tone="onNavy"
        className="relative mx-auto w-full max-w-xl border-t border-navy-foreground/15 pt-5"
        items={[
          { icon: ShieldCheck, label: L("ضمان مكتوب", "Written warranty") },
          { icon: Truck, label: L("توصيل لكل المحافظات", "Delivery to every governorate") },
          { icon: CheckCircle2, label: L("قطع أصلية", "Genuine parts") },
        ]}
      />
    </section>
  );
}
