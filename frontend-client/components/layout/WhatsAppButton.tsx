"use client";

import { useI18n } from "@/lib/i18n";
import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { whatsappHref } from "@/lib/site-config";
import { useSiteConfig } from "@/components/providers/site-config-provider";

/**
 * Floating WhatsApp contact button. Renders nothing when no number is
 * configured, so clearing the setting removes it from the site.
 *
 * Stacked directly above the chat launcher (both live in the bottom
 * inline-start corner). z-20 keeps it under the open chat panel (z-30).
 * On phones both lift by `--sticky-bar-h` (set by StickyActionBar while it
 * is mounted) so they clear the bar; from md up the bar is hidden and the
 * offsets are fixed.
 */
export function WhatsAppButton() {
  const { locale } = useI18n();
  const { contact } = useSiteConfig();

  const href = whatsappHref(
    contact.whatsapp,
    locale === "ar"
      ? "السلام عليكم، عايز أستفسر عن قطع غيار مصاعد."
      : "Hello, I'd like to ask about elevator spare parts.",
  );
  if (!href) return null;

  const label = locale === "ar" ? "تواصل معنا على واتساب" : "Chat on WhatsApp";

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      data-floating-launcher="whatsapp"
      className="group fixed bottom-[calc(var(--sticky-bar-h,0px)+6rem)] start-6 md:bottom-24 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/20 transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <WhatsAppIcon className="h-7 w-7" />
    </a>
  );
}
