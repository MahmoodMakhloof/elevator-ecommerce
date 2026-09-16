"use client";

import { Languages } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Toggles ar/en. Shows the *other* language's name. */
export function LanguageSwitcher({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <Button
      variant="ghost"
      size={compact ? "icon-sm" : "sm"}
      onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
      aria-label={t.common.language}
      title={t.common.switchLanguage}
      className={cn("text-muted-foreground hover:text-foreground", className)}
    >
      <Languages aria-hidden="true" />
      {compact ? null : <span lang={locale === "ar" ? "en" : "ar"}>{t.common.switchLanguage}</span>}
    </Button>
  );
}
