"use client";

/**
 * v2 auth frame (A-Welcome … A-Profile adapted to the web).
 *
 * Phones: a 60px bar (back · language), the four-step progress, then the
 * step on bg with its primary action at the bottom (thumb zone). The site
 * header, footer and bottom bar step aside here (components/layout/chrome.ts).
 *
 * Desktop: the form column on the reading side and the navy welcome panel
 * of A-Welcome on the other, with the floors drawing — the one ink surface
 * of the screen (ق٢: under a third of the width).
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { BackButton } from "@/components/v2/AppBar";
import { useI18n } from "@/lib/i18n";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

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

  return (
    <div data-v2 className="flex min-h-[100dvh] bg-background lg:min-h-[calc(100dvh-var(--header-h)-2.25rem)]">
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
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-5 pb-6 lg:justify-center lg:py-12">
          {step ? (
            <div className="pb-6 lg:pb-8">
              <StepBar step={step} />
            </div>
          ) : null}
          <div className="flex flex-1 flex-col lg:flex-none">{children}</div>
        </div>
      </div>

      {/* Welcome panel (desktop) */}
      <aside className="relative hidden w-[32%] max-w-[480px] shrink-0 overflow-hidden bg-ink text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <FloorsArt className="pointer-events-none absolute -end-2 top-16 h-[300px] w-[240px] opacity-90" />
        <Link href="/" aria-label="Montra" className="focus-ring relative self-start rounded-md text-white">
          <MontraLogo size="md" variant="mono" />
        </Link>
        <div className="relative flex max-w-[300px] flex-col gap-4">
          <p className="m-0 text-[26px] font-bold leading-[1.4]">{c.auth.welcomeTitle}</p>
          <p className="m-0 text-sm leading-[1.7] text-on-ink-muted">{c.auth.welcomeBody}</p>
        </div>
      </aside>
    </div>
  );
}
