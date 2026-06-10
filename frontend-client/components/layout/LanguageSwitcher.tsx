"use client";

import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Languages } from "lucide-react";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale } = useI18n();

  const toggleLanguage = () => {
    setLocale(locale === "ar" ? "en" : "ar");
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggleLanguage}
      className={cn(
        "gap-1.5 px-2.5 font-semibold text-muted-foreground hover:text-foreground",
        className
      )}
      title={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}
      aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}
    >
      <Languages className="h-4 w-4" />
      <span className="text-sm font-semibold tracking-wide">
        {locale === "ar" ? "EN" : "ع"}
      </span>
    </Button>
  );
}
