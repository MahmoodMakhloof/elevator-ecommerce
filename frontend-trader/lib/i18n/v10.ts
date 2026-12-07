/**
 * Copy for the v10 seller follow-ups in the trader portal (decline reasons,
 * «هل تمت الصفقة؟», «تعذّر التوفير», item-request price / stock, factory
 * shipping note, autoApproved join, temporary password hint, support refs).
 * Modern Standard Arabic plus English; Latin digits. Its own file so it never
 * collides with the message catalogs under ./messages.
 */
"use client";

import { useI18n } from "./context";

const ar = {
  common: {
    optional: "اختياري",
    cancel: "تراجع",
    failed: "تعذّر تنفيذ الطلب. حاول مرة أخرى.",
  },
  decline: {
    title: "لماذا لا تستطيع الرد؟",
    body: "سنخفي الطلب ونوقف التذكير. سببك يساعدنا على إرسال طلبات تناسبك.",
    reasons: {
      OUT_OF_STOCK: "غير متوفر",
      NOT_MY_CATEGORY: "ليس من تخصصي",
      PRICE_UNKNOWN: "لا أعرف السعر",
      OTHER: "سبب آخر",
    } as Record<string, string>,
    note: "ملاحظة",
    notePlaceholder: "اكتب السبب باختصار",
    confirm: "أخفِ الطلب",
  },
  deal: {
    card: "تواصل معك العميل على هذا الطلب. هل تمت الصفقة؟",
    answer: "أجب",
    title: "هل تمت الصفقة؟",
    body: "أخبرنا إن تمّ البيع وبكم تقريبًا؛ يساعدنا ذلك على عرض أسعار السوق بدقة. لا تظهر إجابتك للعميل.",
    sold: "نعم، تم البيع",
    notSold: "لا، لم يتم البيع",
    amount: "بكم تقريبًا؟",
    confirm: "أرسل الإجابة",
    saved: "شكرًا، سُجّلت إجابتك",
    tooSoon: (when: string) => `يمكنك الإجابة بعد مرور 48 ساعة على تواصل العميل معك${when ? ` (من ${when})` : ""}.`,
    yourAnswer: "إجابتك",
    change: "تعديل",
  },
  cannotSource: {
    action: "تعذّر التوفير",
    title: "تعذّر توفير هذا الطلب؟",
    body: "سننقل الطلب إلى مورد آخر أو يتولاه فريق مونترا. لا يمكن التراجع عن ذلك.",
    reason: "السبب",
    placeholder: "مثال: نفد المخزون عند المورد",
    confirm: "تأكيد",
    done: "نُقل الطلب. شكرًا لإبلاغنا.",
  },
  itemRequest: {
    priceTitle: "سعرك ومخزونك",
    priceHint: "اختياري: عند الموافقة على الصنف نُنشئ عرضك عليه بهذا السعر والكمية.",
    price: "سعرك",
    stock: "الكمية المتوفرة",
    priceBad: "أدخل سعرًا أكبر من صفر.",
    stockBad: "أدخل عددًا صحيحًا من 0 فأكثر.",
  },
  ship: {
    note: "ملاحظة الشحن",
    notePlaceholder: "شركة الشحن، رقم السائق، أي تفاصيل تهم العميل",
    eta: "الوصول المتوقع",
    hint: "يصل ما تكتبه إلى العميل مع إشعار الشحن.",
  },
  join: {
    readyTitle: "حسابك جاهز",
    readyBody: "وثّقنا رقمك وفتحنا حسابك. سجّل الدخول بالرقم نفسه لتبدأ، وستراجع الإدارة بيانات نشاطك لاحقًا.",
    signIn: "سجّل الدخول",
  },
  tempPassword: "دخلت بكلمة مرور مؤقتة؟ غيّر كلمة المرور المؤقتة من الإعدادات.",
  tempPasswordCta: "غيّرها الآن",
  support: {
    help: "تحتاج مساعدة في هذا الطلب؟ تواصل مع الدعم",
    about: "بخصوص",
  },
};

type Dict = typeof ar;

const en: Dict = {
  common: {
    optional: "Optional",
    cancel: "Back",
    failed: "Something went wrong. Please try again.",
  },
  decline: {
    title: "Why can't you answer?",
    body: "We will hide the request and stop the reminders. Your reason helps us send you requests that fit.",
    reasons: {
      OUT_OF_STOCK: "Out of stock",
      NOT_MY_CATEGORY: "Not my category",
      PRICE_UNKNOWN: "I don't know the price",
      OTHER: "Other reason",
    },
    note: "Note",
    notePlaceholder: "Briefly, why",
    confirm: "Hide request",
  },
  deal: {
    card: "The customer contacted you on this request. Did the deal happen?",
    answer: "Answer",
    title: "Did the deal happen?",
    body: "Tell us if you sold and for about how much; it helps us show accurate market prices. The customer never sees it.",
    sold: "Yes, sold",
    notSold: "No, not sold",
    amount: "About how much?",
    confirm: "Send answer",
    saved: "Thanks, your answer was saved",
    tooSoon: (when) => `You can answer 48 hours after the customer contacted you${when ? ` (from ${when})` : ""}.`,
    yourAnswer: "Your answer",
    change: "Change",
  },
  cannotSource: {
    action: "Cannot source",
    title: "Cannot source this order?",
    body: "We will move it to another supplier or the Montra team will take it. This cannot be undone.",
    reason: "Reason",
    placeholder: "e.g. out of stock at the source",
    confirm: "Confirm",
    done: "The order was moved. Thanks for telling us.",
  },
  itemRequest: {
    priceTitle: "Your price and stock",
    priceHint: "Optional: when the item is approved we create your listing with this price and quantity.",
    price: "Your price",
    stock: "Quantity in stock",
    priceBad: "Enter a price above zero.",
    stockBad: "Enter a whole number, 0 or more.",
  },
  ship: {
    note: "Shipping note",
    notePlaceholder: "Carrier, driver phone, anything the customer should know",
    eta: "Expected arrival",
    hint: "The customer reads this with the shipping notice.",
  },
  join: {
    readyTitle: "Your account is ready",
    readyBody: "We verified your number and opened your account. Sign in with the same number to start; our team will review your business details later.",
    signIn: "Sign in",
  },
  tempPassword: "Signed in with a temporary password? Change the temporary password in settings.",
  tempPasswordCta: "Change it now",
  support: {
    help: "Need help with this order? Contact support",
    about: "About",
  },
};

export const v10Copy = { ar, en };

export function useV10(): Dict & { ar: boolean } {
  const { locale } = useI18n();
  return { ...(locale === "en" ? en : ar), ar: locale !== "en" };
}

/** Western digits from what was typed (Arabic-Indic digits, separators). */
export function parseAmount(v: string): number {
  return Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,،\s]/g, ""));
}
