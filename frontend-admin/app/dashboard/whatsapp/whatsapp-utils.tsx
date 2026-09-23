"use client";

import { Fragment, useEffect, useRef } from "react";
import type { WhatsAppConversationSummary, WhatsAppSessionStatus } from "@/lib/api/client";

export const SESSION_STATUS: Record<
  WhatsAppSessionStatus,
  { label: string; className: string }
> = {
  WORKING: {
    label: "متصل",
    className: "border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-300",
  },
  SCAN_QR_CODE: {
    label: "في انتظار مسح الكود",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300",
  },
  STARTING: {
    label: "جارٍ التشغيل",
    className: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300",
  },
  STOPPED: {
    label: "غير مربوط",
    className: "border-border bg-muted text-muted-foreground",
  },
  FAILED: {
    label: "فشل الاتصال",
    className: "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300",
  },
  UNKNOWN: {
    label: "حالة غير معروفة",
    className: "border-border bg-muted text-muted-foreground",
  },
};

/**
 * Runs `callback` every `ms` while `enabled` and the tab is visible.
 * Hidden tabs stop polling entirely; coming back fires one call right away so
 * the screen is fresh without waiting a full interval.
 */
export function usePolling(callback: () => void, ms: number, enabled = true) {
  const saved = useRef(callback);
  useEffect(() => {
    saved.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer === null) timer = setInterval(() => saved.current(), ms);
    };
    const stop = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        saved.current();
        start();
      }
    };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ms, enabled]);
}

const rtf = new Intl.RelativeTimeFormat("ar-EG", { numeric: "auto" });

/** "من ٥ دقائق" style label; falls back to a date after a week. */
export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diffSec = Math.round((then - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 45) return "الآن";
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(diffSec / 86400), "day");
  return new Date(iso).toLocaleDateString("ar-EG", { day: "numeric", month: "short" });
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleString("ar-EG", {
    hour: "numeric",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  });
}

export function formatPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d]/g, "");
  return digits ? `+${digits}` : phone;
}

export function conversationTitle(c: Pick<WhatsAppConversationSummary, "displayName" | "phone" | "chatId">): string {
  return c.displayName?.trim() || formatPhone(c.phone) || c.chatId.replace(/@.*$/, "");
}

// Only http(s) and bare www. links are made clickable, so a message can never
// smuggle a javascript: or data: URL into an anchor.
const LINK_RE = /(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi;
const TRAILING_PUNCT = /[.,،؛:!?)\]}»"']+$/;

/** Renders a message body with clickable links. Whitespace is preserved by the caller's CSS. */
export function Linkified({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK_RE)) {
    const start = match.index ?? 0;
    let url = match[0];
    const trailing = url.match(TRAILING_PUNCT)?.[0] ?? "";
    if (trailing) url = url.slice(0, -trailing.length);
    if (start > last) parts.push(text.slice(last, start));
    const href = url.startsWith("http") ? url : `https://${url}`;
    parts.push(
      <a
        key={start}
        href={href}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="break-all text-primary underline underline-offset-2"
        dir="ltr"
      >
        {url}
      </a>,
    );
    last = start + url.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts.map((p, i) => (typeof p === "string" ? <Fragment key={`t${i}`}>{p}</Fragment> : p))}</>;
}

/** The API client already maps server errors to Arabic; this just picks it up. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
