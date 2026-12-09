/**
 * Meta «Lead»: the browser Pixel event and the ids the server needs to send the
 * matching Conversions API event. Both carry the same event id, so Meta counts
 * the lead once (deduplication). Nothing here sends personal data: the server
 * hashes the phone it already has.
 */
import { META_PIXEL_ID } from "@/lib/analytics/config";
import { readFirstTouch } from "./capture";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

export function newLeadEventId(): string {
  try {
    return `lead_${crypto.randomUUID()}`;
  } catch {
    return `lead_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  }
}

function cookie(name: string): string | undefined {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : undefined;
}

/** Ids for the server's Conversions API event (browser id cookies + page URL). */
export function metaContext(eventId: string): Record<string, string | undefined> {
  const touch = readFirstTouch();
  const fbp = cookie("_fbp");
  let fbc = cookie("_fbc");
  if (!fbc && touch?.fbclid) fbc = `fb.1.${new Date(touch.capturedAt ?? Date.now()).getTime()}.${touch.fbclid}`;
  return { metaEventId: eventId, fbp, fbc, pageUrl: window.location.origin + window.location.pathname };
}

/** Browser-side Lead; a no-op until the Pixel is configured and loaded. */
export function trackMetaLead(eventId: string): void {
  if (!META_PIXEL_ID) return;
  try {
    window.fbq?.("track", "Lead", {}, { eventID: eventId });
  } catch {
    /* tracking never breaks the page */
  }
}
