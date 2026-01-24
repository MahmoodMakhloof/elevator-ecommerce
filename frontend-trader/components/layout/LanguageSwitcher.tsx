"use client";

import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Languages } from "lucide-react";

export function LanguageSwitcher() {
  const { locale, setLocale } = useI18n();

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
      className="gap-2"
    >
      <Languages className="h-4 w-4" />
      <span className="hidden sm:inline">
        {locale === 'ar' ? 'English' : 'العربية'}
      </span>
    </Button>
  );
}
