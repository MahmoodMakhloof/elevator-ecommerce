"use client";

import { useEffect } from "react";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import { trackEvent } from "@/lib/analytics/track";

/**
 * Records WhatsApp and phone clicks from anywhere on the site.
 *
 * One delegated listener instead of an onClick per link: contact links live in
 * the header, footer, floating button, service pages and CMS content, and a
 * per-link handler would silently miss whichever one is added next.
 */
export function ContactClickTracker() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!link) return;
      const href = link.getAttribute("href") || "";
      const page = window.location.pathname;
      if (/wa\.me|whatsapp\.com|^whatsapp:/i.test(href)) {
        trackEvent(CONVERSION_EVENTS.whatsappClick, { page });
      } else if (href.startsWith("tel:")) {
        trackEvent(CONVERSION_EVENTS.phoneClick, { page });
      }
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
