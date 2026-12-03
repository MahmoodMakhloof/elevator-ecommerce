"use client";

import Link from "next/link";
import { Moon, Phone, Sun } from "lucide-react";
import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { useMounted } from "@/lib/hooks/useMounted";
import { useI18n } from "@/lib/i18n";
import { whatsappHref } from "@/lib/site-config";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { LanguageSwitcher } from "./LanguageSwitcher";

interface UtilityBarProps {
  className?: string;
}

/**
 * The thin strip above the header: how to reach a human, the company pages
 * a visitor looks for once and rarely again, and the two preferences.
 *
 * It scrolls away with the page: none of it needs to follow the visitor, and
 * moving it out of the sticky bar keeps that bar to what a buyer uses on
 * every page (search, categories, cart, account).
 */
export function UtilityBar({ className }: UtilityBarProps) {
  const { t, locale } = useI18n();
  const { contact } = useSiteConfig();
  const { toggle: toggleTheme, isDark } = useTheme();
  const mounted = useMounted();

  const ar = locale === "ar";
  const phone = contact.phonePrimary;
  const wa = whatsappHref(
    contact.whatsapp,
    ar
      ? "السلام عليكم، أريد الاستفسار عن قطع غيار مصاعد."
      : "Hello, I'd like to ask about elevator spare parts.",
  );

  const themeLabel = isDark
    ? ar
      ? "الوضع الفاتح"
      : "Light mode"
    : ar
      ? "الوضع الداكن"
      : "Dark mode";

  const link =
    "inline-flex h-7 items-center gap-1.5 rounded px-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const divider = <span aria-hidden className="h-3.5 w-px bg-border" />;

  const company = [
    { href: "/how-it-works", label: t.nav.howItWorks },
    { href: "/support", label: t.nav.support },
    { href: "/about", label: t.nav.about },
  ];

  return (
    <div className={cn("border-b border-border bg-surface text-muted-foreground", className)}>
      <div className="container mx-auto flex h-9 items-center gap-2 px-3 sm:px-5 lg:px-8">
        {phone ? (
          <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={link}>
            <Phone className="h-3.5 w-3.5" />
            <span>{ar ? "اتصل بنا" : "Call us"}</span>
            <span dir="ltr" className="font-semibold text-foreground/80">
              {phone}
            </span>
          </a>
        ) : null}
        {phone && wa ? divider : null}
        {wa ? (
          <a href={wa} target="_blank" rel="noopener noreferrer" className={link}>
            <WhatsAppIcon className="h-3.5 w-3.5 text-[#25D366]" />
            <span>{ar ? "واتساب" : "WhatsApp"}</span>
          </a>
        ) : null}

        <div className="ms-auto flex items-center gap-1">
          {company.map((c) => (
            <Link key={c.href} href={c.href} className={link}>
              {c.label}
            </Link>
          ))}
          <span aria-hidden className="mx-1.5 h-3.5 w-px bg-border" />
          <LanguageSwitcher className="h-7 rounded px-1.5 text-xs" />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={themeLabel}
            title={themeLabel}
            className={cn(link, "w-7 justify-center px-0")}
          >
            {mounted && isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
