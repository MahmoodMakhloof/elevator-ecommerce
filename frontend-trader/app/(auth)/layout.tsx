"use client";

import { CheckCircle2 } from "lucide-react";

import { MontraMark } from "@/components/brand/MontraLogo";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { useI18n } from "@/lib/i18n";

/**
 * Montra auth frame (mirrors the storefront login): brand panel on large
 * screens, a single form card everywhere. Pages render only the card body via
 * <AuthCard>.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const points = [t.auth.brand.point1, t.auth.brand.point2, t.auth.brand.point3];

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1fr_minmax(30rem,36rem)]">
      <aside className="relative hidden overflow-hidden border-e border-border bg-ink text-ink-foreground lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="bg-engineered-grid pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative flex items-center gap-3">
          <MontraMark className="h-10 w-10" />
          <span className="flex flex-col leading-tight">
            <span className="text-lg font-bold uppercase tracking-[0.16em]">Montra</span>
            <span className="text-sm text-muted-foreground">{t.auth.brand.portalName}</span>
          </span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-bold leading-tight tracking-tight">{t.auth.brand.tagline}</h2>
          <ul className="mt-8 flex flex-col gap-4">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-3 text-base">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-muted-foreground">© {new Date().getFullYear()} Montra</p>
      </aside>

      <div className="flex flex-col bg-surface px-4 py-6 sm:px-6 lg:bg-background">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 lg:invisible">
            <MontraMark className="h-8 w-8" />
            <span className="text-sm font-bold uppercase tracking-[0.14em]">Montra</span>
          </div>
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">{children}</main>
      </div>
    </div>
  );
}
