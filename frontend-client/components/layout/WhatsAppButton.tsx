"use client";

import { useI18n } from "@/lib/i18n";
import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { whatsappHref } from "@/lib/site-config";
import { useSiteConfig } from "@/components/providers/site-config-provider";

/**
 * Floating WhatsApp contact button. Renders nothing when no number is
 * configured, so clearing the setting removes it from the site.
 *
 * Sits above the chat widget's corner by offsetting along the opposite edge:
 * the chat bubble is on the end side, this one on the start side, so neither
 * covers the other on a phone.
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
      className="group fixed bottom-6 start-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/20 transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <WhatsAppIcon className="h-7 w-7" />
    </a>
  );
}
