"use client";

/**
 * v2 auth frame (A-Welcome … A-Profile adapted to the web).
 *
 * Phones: a 60px bar (back · language), the four-step progress, then the
 * step on bg with its primary action at the bottom (thumb zone). The site
 * header, footer and bottom bar step aside here (components/layout/chrome.ts).
 *
 * Desktop (2026-12 redesign): the form column on the reading side and, on
 * the other half, the navy panel with the home's tower, the platform's
 * promise and three reasons to sign in.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { BackButton } from "@/components/v2/AppBar";
import { useI18n } from "@/lib/i18n";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";
import { HeroScene } from "@/components/home/v11/HeroScene";
import { useHomeCopy } from "@/lib/i18n/home";

const POINTS = {
  ar: ["اطلب مرة واحدة، وقارن عروض الموثّقين.", "رقمك لا يظهر لأحد إلا إذا اخترت التواصل.", "دخول برمز على واتساب، دون كلمة مرور."],
  en: ["Ask once and compare offers from verified partners.", "Your number stays hidden until you choose to share it.", "Sign in with a WhatsApp code, no password."],
};

/** The floors drawing of A-Welcome: three done (action), the current one amber. */
export function FloorsArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 200" aria-hidden className={className}>
      <rect x="40" y="0" width="90" height="200" fill="hsl(var(--ink-2))" />
      <circle cx="85" cy="40" r="12" fill="hsl(var(--action))" />
      <circle cx="85" cy="80" r="12" fill="hsl(var(--action))" />
      <circle cx="85" cy="120" r="15" fill="hsl(var(--signal))" />
      <circle cx="85" cy="160" r="12" fill="hsl(var(--ink))" />
    </svg>
  );
}

export function StepBar({ step, of = 4 }: { step: number; of?: number }) {
  const c = useV2();
  return (
    <div role="progressbar" aria-valuemin={1} aria-valuemax={of} aria-valuenow={step} aria-label={c.auth.step(step, of)} className="flex gap-2">
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors duration-200", i < step ? "bg-action" : "bg-border")} />
      ))}
    </div>
  );
}

/**
 * Back from an auth screen: the previous page when there is one, else home.
 * With a ?redirect= target (a protected page that sent the visitor here) the
 * previous entry may be that very page, which would bounce straight back to
 * sign-in: go home instead.
 */
export function useLeaveAuth(protectedTarget?: string | null) {
  const router = useRouter();
  return () => {
    if (!protectedTarget && typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push("/");
  };
}

export function AuthShell({
  children,
  step,
  onBack,
}: {
  children: ReactNode;
  step?: number;
  /** What the back arrow does (a step back inside the page, or useLeaveAuth). */
  onBack: () => void;
}) {
  const { locale, setLocale } = useI18n();
  const c = useV2();
  const h = useHomeCopy();

  return (
    <div data-v2 className="flex min-h-[100dvh] bg-background">
      {/* Form column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-[60px] items-center gap-1 pe-4 ps-2 lg:hidden">
          <BackButton onClick={onBack} label={c.nav.back} />
          <Link href="/" aria-label="Montra" className="focus-ring mx-auto rounded-md text-foreground">
            <MontraLogo size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
            aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}
            className="focus-ring press h-11 rounded-md border-[1.5px] border-border-strong bg-card px-3 text-[13px] font-medium"
          >
            {locale === "ar" ? c.auth.english : c.auth.arabic}
          </button>
        </div>
        <div className="hidden h-[72px] items-center justify-between px-10 lg:flex">
          <BackButton onClick={onBack} label={c.nav.back} />
          <button
            type="button"
            onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
            aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}
            className="focus-ring press h-11 rounded-full px-4 text-sm font-semibold text-action-text hover:bg-action-soft"
          >
            {locale === "ar" ? c.auth.english : c.auth.arabic}
          </button>
        </div>
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-5 pb-6 lg:justify-center lg:pb-16">
          {step ? (
            <div className="pb-6 lg:pb-8">
              <StepBar step={step} />
            </div>
          ) : null}
          <div className="flex flex-1 flex-col lg:flex-none">{children}</div>
        </div>
      </div>

      {/* Welcome panel (desktop, 2026-12 redesign): the home's tower on navy,
          the platform's promise and three reasons to sign in. */}
      <aside className="relative hidden w-1/2 shrink-0 flex-col justify-center gap-8 overflow-hidden bg-ink p-12 text-ink-foreground lg:flex">
        <Link href="/" aria-label="Montra" className="focus-ring absolute start-12 top-10 rounded-md text-ink-foreground">
          <MontraLogo size="md" variant="mono" />
        </Link>
        <HeroScene label={c.auth.welcomeTitle} className="max-w-[22rem]" />
        <div className="mx-auto flex max-w-[28rem] flex-col gap-4">
          <p className="m-0 text-[28px] font-bold leading-[1.45]">{h.hero.badge}</p>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {POINTS[h.ar ? "ar" : "en"].map((p) => (
              <li key={p} className="flex items-start gap-3 text-[15px] leading-[1.7] text-on-ink-muted">
                <Check aria-hidden className="mt-1 size-5 shrink-0 text-action-on-ink" strokeWidth={2.25} />
                {p}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
