/**
 * Copy of the portal assistant «مساعد مونترا» (Modern Standard Arabic + English),
 * kept with the chat code (the portal catalogs are shared files). Card labels
 * arrive localized from the server.
 */
"use client";

import { useOptionalI18n } from "@/lib/i18n/context";

const ar = {
  title: "مساعد مونترا",
  open: "افتح المساعد",
  close: "إغلاق",
  empty: "اسألني عن الطلبات الواردة أو اطلب: «لخّص الطلبات الجديدة»، «جهّز عرضًا على طلب»، «طلبات المتجر».",
  placeholder: "اكتب رسالتك...",
  send: "إرسال",
  typing: "يكتب...",
  error: "حدث خطأ، حاول مرة أخرى.",
  confirming: "جارٍ التنفيذ...",
  confirmed: "تم التنفيذ",
  cancelled: "أُلغي",
  expired: "انتهت مهلة التأكيد",
  actionFailed: "تعذّر التنفيذ. حاول مرة أخرى.",
  call: "اتصال",
  whatsapp: "واتساب",
  // Chips per audience: a parts supplier never gets «طلبات الكبائن», a factory never «طلبات المتجر».
  quickSupplier: ["لخّص الطلبات الجديدة", "طلبات المتجر"],
  quickFactory: ["لخّص الطلبات الجديدة", "طلبات الكبائن"],
  emptyFactory: "اسألني عن الطلبات الواردة أو اطلب: «لخّص الطلبات الجديدة»، «طلبات الكبائن».",
};

type Copy = typeof ar;

const en: Copy = {
  title: "Montra assistant",
  open: "Open the assistant",
  close: "Close",
  empty: "Ask about incoming requests, or say: “Summarize new requests”, “Draft an offer on a request”, “Shop orders”.",
  placeholder: "Type your message...",
  send: "Send",
  typing: "Typing...",
  error: "Something went wrong, please try again.",
  confirming: "Working...",
  confirmed: "Done",
  cancelled: "Cancelled",
  expired: "Confirmation expired",
  actionFailed: "Could not do it. Please try again.",
  call: "Call",
  whatsapp: "WhatsApp",
  quickSupplier: ["Summarize new requests", "Shop orders"],
  quickFactory: ["Summarize new requests", "Cabin orders"],
  emptyFactory: "Ask about incoming requests, or say: “Summarize new requests”, “Cabin orders”.",
};

export function useAssistantCopy(): Copy & { locale: "ar" | "en"; dir: "rtl" | "ltr" } {
  const ctx = useOptionalI18n();
  const isEn = ctx?.locale === "en";
  return { ...(isEn ? en : ar), locale: isEn ? "en" : "ar", dir: isEn ? "ltr" : "rtl" };
}

/** Portal pages only (same-site paths the server sent for business screens). */
export function portalHref(link?: { portal?: string } | null): string | null {
  const p = link?.portal;
  return typeof p === "string" && p.startsWith("/") && !p.startsWith("//") ? p : null;
}

export function safeWhatsappUrl(url: string | null | undefined): string | null {
  return typeof url === "string" && /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(url) ? url : null;
}

export function telHref(phone: string | null | undefined): string | null {
  if (typeof phone !== "string") return null;
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.length >= 6 ? `tel:${digits}` : null;
}
