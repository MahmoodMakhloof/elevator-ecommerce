"use client";

import { useI18n } from "@/lib/i18n/context";
import { Languages } from "lucide-react";
import { motion } from "framer-motion";

export function LanguageSwitcher() {
  const { locale, setLocale } = useI18n();

  const toggleLanguage = () => {
    setLocale(locale === 'ar' ? 'en' : 'ar');
  };

  return (
    <motion.button
      onClick={toggleLanguage}
      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 hover:border-primary/40 transition-all duration-300 text-sm font-semibold"
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
    >
      <Languages className="w-4 h-4 text-primary" />
      <span className="text-white">{locale === 'ar' ? 'EN' : 'عربي'}</span>
    </motion.button>
  );
}
