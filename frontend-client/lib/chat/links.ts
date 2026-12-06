/** Pure helpers for the assistant cards (tested in links.test.ts). */

import type { ChatCardLink } from "./types";

const TRADER_WEB = (process.env.NEXT_PUBLIC_TRADER_URL || "https://trader.montralift.com").replace(/\/+$/, "");

/**
 * Where a card opens on this site: its own path, or the trader portal for business screens.
 * Takes the full card link (web / portal / app); the app route is ignored on the web.
 */
export function cardHref(link?: ChatCardLink | null): string | null {
  if (!link) return null;
  if (link.web && link.web.startsWith("/") && !link.web.startsWith("//")) return link.web;
  if (link.portal && link.portal.startsWith("/") && !link.portal.startsWith("//")) return `${TRADER_WEB}${link.portal}`;
  return null;
}

/** Only https WhatsApp links and tel: numbers are rendered as links. */
export function safeWhatsappUrl(url: string | null | undefined): string | null {
  return typeof url === "string" && /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(url) ? url : null;
}

export function telHref(phone: string | null | undefined): string | null {
  if (typeof phone !== "string") return null;
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.length >= 6 ? `tel:${digits}` : null;
}
