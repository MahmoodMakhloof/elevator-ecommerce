"use client";

import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { useV2 } from "@/lib/i18n/v2";
import { SITE_URL } from "@/lib/seo/site";
import { whatsappHref } from "@/lib/site-config";
import { cn } from "@/lib/utils";

export interface AskedPart {
  name: string;
  quantity: number;
  /** A catalogue product: its short link goes with the message. */
  itemId?: string;
}

const LOOK = {
  button: "press h-12 w-full rounded-md border-[1.5px] border-border-strong bg-card px-4 text-[15px] font-semibold hover:border-action/50",
  icon: "press h-12 w-14 shrink-0 rounded-md border-[1.5px] border-border-strong bg-card hover:border-action/50",
  link: "min-h-11 rounded-sm text-[15px] font-medium hover:underline",
};

/**
 * «بكام؟» on WhatsApp, for whoever would rather write than fill a form or sign in: the parts, their quantities and the
 * product's link are in the message already, and the assistant answers about that very product (backend
 * chat/agent/asked-item.ts). Not shown while the site has no number. ContactClickTracker counts the click.
 */
export function WhatsAppAsk({ parts, look, label, className }: { parts: AskedPart[]; look: keyof typeof LOOK; label?: string; className?: string }) {
  const c = useV2();
  const { contact } = useSiteConfig();
  const href = whatsappHref(
    contact.whatsapp,
    c.market.whatsAppMessage(parts.map((p) => ({ name: p.name.trim(), quantity: p.quantity, url: p.itemId ? `${SITE_URL}/items/${p.itemId}` : "" })).filter((p) => p.name)),
  );
  if (!href) return null;
  const words = label ?? c.market.askWhatsApp;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={look === "icon" ? words : undefined}
      className={cn("focus-ring flex items-center justify-center gap-2 text-foreground", LOOK[look], className)}
    >
      <WhatsAppIcon className={cn("shrink-0 text-success", look === "icon" ? "size-6" : "size-5")} />
      {look === "icon" ? null : words}
    </a>
  );
}
