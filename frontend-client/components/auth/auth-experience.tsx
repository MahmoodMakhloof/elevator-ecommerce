"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { BusinessShowcase } from "./business-showcase";

/**
 * Shared frame for the auth screens.
 * Phones: the form alone. lg+: form + the navy brand panel side by side.
 */
export function AuthExperience({
  children,
  mode,
  back,
}: {
  children: ReactNode;
  mode: "login" | "register" | "recover";
  /** Where the top back link goes; defaults to the home page. */
  back?: { href: string; label: string };
}) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const eyebrow =
    mode === "login"
      ? L("حساب مونترا", "Montra account")
      : mode === "register"
        ? L("انضم إلى مونترا", "Join Montra")
        : L("استعادة الحساب", "Account recovery");

  return (
    <div className="grid w-full bg-background lg:min-h-[calc(100dvh-6.5rem)] lg:grid-cols-2">
      <BusinessShowcase />

      <section className="flex flex-col px-4 pb-6 pt-3 sm:px-6 lg:px-12 lg:py-8 xl:px-16">
        <div className="flex items-center justify-between gap-4">
          <Button variant="ghost" size="lg" asChild className="-ms-3 px-3 text-muted-foreground hover:text-foreground">
            <Link href={back?.href ?? "/"}>
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {back?.label ?? L("العودة للرئيسية", "Back to home")}
            </Link>
          </Button>
          <span className="hidden text-caption font-semibold uppercase tracking-widest text-muted-foreground sm:inline">
            {eyebrow}
          </span>
        </div>

        <div className="mx-auto w-full max-w-md py-6 sm:py-10 lg:my-auto lg:py-12">
          {children}
        </div>

        <div className="mx-auto flex w-full max-w-md items-center justify-between gap-4 border-t border-border pt-2 text-caption text-muted-foreground lg:mx-0 lg:max-w-none">
          <span>© {new Date().getFullYear()} Montra</span>
          <div className="flex gap-1">
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center rounded px-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {L("الخصوصية", "Privacy")}
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-11 items-center rounded px-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {L("الشروط والأحكام", "Terms")}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
