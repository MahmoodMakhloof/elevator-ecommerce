"use client";

import { useI18n } from "@/lib/i18n/context";
import { Languages } from "lucide-react";
import { motion } from "framer-motion";

export function LanguageSwitcher() {
  const { locale, setLocale } = useI18n();

  const toggleLanguage = () => {
    setLocale(locale === "ar" ? "en" : "ar");
  };

  return (
    <motion.button
      onClick={toggleLanguage}
      aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}
      className="flex items-center gap-2 rounded-full border border-border bg-card/60 px-3.5 py-2 text-sm font-semibold text-foreground shadow-xs backdrop-blur transition-colors duration-200 hover:border-electric/40 hover:bg-accent"
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.96 }}
    >
      <Languages className="h-4 w-4 text-electric" />
      <span className="leading-none">{locale === "ar" ? "EN" : "عربي"}</span>
    </motion.button>
  );
}
