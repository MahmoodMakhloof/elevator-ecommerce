/**
 * Copy of the assistant widget «مساعد مونترا» (Modern Standard Arabic + English).
 * Kept with the chat code so the widget owns its catalog (translations.ts is
 * a shared file). Card labels themselves come localized from the server.
 */
"use client";

import { useI18nOptional } from "@/lib/i18n";

const ar = {
  title: "مساعد مونترا",
  open: "افتح المساعد",
  close: "إغلاق",
  empty: "اسألني عن قطعة أو عطل، أو اطلب: «أين طلبي؟»، «قارن العروض على طلبي»، «اطلب فنيًا».",
  emptyGuest: "اسألني عن قطعة أو عطل. سجّل الدخول لأتابع طلباتك وأنفّذها لك.",
  placeholder: "اكتب رسالتك...",
  send: "إرسال",
  attach: "ارفع صورة قطعة",
  photo: "صورة قطعة",
  typing: "يكتب...",
  error: "حدث خطأ، حاول مرة أخرى.",
  imageError: "تعذّر تحليل الصورة، حاول مرة أخرى.",
  addedToCart: "أُضيفت إلى السلة",
  addToCart: "أضف إلى السلة",
  confirming: "جارٍ التنفيذ...",
  confirmed: "تم التنفيذ",
  cancelled: "أُلغي",
  expired: "انتهت مهلة التأكيد",
  actionFailed: "تعذّر التنفيذ. حاول مرة أخرى.",
  open_: "فتح",
  call: "اتصال",
  whatsapp: "واتساب",
  quick: ["أين طلبي؟", "طلبات الأسعار والعروض", "اطلب فنيًّا أو شركة"],
};

type Copy = typeof ar;

const en: Copy = {
  title: "Montra assistant",
  open: "Open the assistant",
  close: "Close",
  empty: "Ask about a part or a fault, or say: “Where is my order?”, “Compare the offers on my request”, “Book a technician”.",
  emptyGuest: "Ask about a part or a fault. Sign in so I can follow and act on your orders.",
  placeholder: "Type your message...",
  send: "Send",
  attach: "Upload a part photo",
  photo: "Part photo",
  typing: "Typing...",
  error: "Something went wrong, please try again.",
  imageError: "Could not read the photo, please try again.",
  addedToCart: "Added to cart",
  addToCart: "Add to cart",
  confirming: "Working...",
  confirmed: "Done",
  cancelled: "Cancelled",
  expired: "Confirmation expired",
  actionFailed: "Could not do it. Please try again.",
  open_: "Open",
  call: "Call",
  whatsapp: "WhatsApp",
  quick: ["Where is my order?", "My price requests and offers", "Book a technician"],
};

export function useChatCopy(): Copy & { locale: "ar" | "en"; dir: "rtl" | "ltr" } {
  const { locale } = useI18nOptional();
  const en_ = locale === "en";
  return { ...(en_ ? en : ar), locale: en_ ? "en" : "ar", dir: en_ ? "ltr" : "rtl" };
}

export { cardHref, safeWhatsappUrl, telHref } from "./links";
