/**
 * Copy for the trader performance report (growth item 6), Modern Standard
 * Arabic plus English, Latin digits. Its own file so it never collides with
 * the message catalogs under ./messages.
 */
"use client";

import { useI18n } from "./context";
import { counted } from "./nouns";

const ar = {
  title: "تقرير أدائك",
  subtitle: "أرقامك في السوق المفتوح خلال الشهر، بتوقيت بلدك.",
  link: "تقرير الشهر",
  current: "هذا الشهر",
  previous: "الشهر الماضي",
  headline: (r: Numbers) =>
    r.received
      ? `وصلك ${counted("طلب", String(r.received))}. شاهدت ${r.seen}، ورددت على ${r.replied}، واختارك العملاء في ${r.chosen}.`
      : "لم يصلك أي طلب في هذه الفترة.",
  received: "طلبات وصلتك",
  seen: "شاهدتها",
  replied: "رددت عليها",
  chosen: "اختاروك",
  speed: "متوسط سرعة ردك",
  minutes: (n: number) => (n ? counted("دقيقة", String(n)) : "أقل من دقيقة"),
  rank: "ترتيبك بين تجار قسمك",
  rankOf: (rank: number, of: number) => `${rank} من ${of}`,
  rankIn: (name: string) => `في قسم ${name} ببلدك`,
  rankNone: "لا يوجد تجار آخرون في قسمك للمقارنة بعد.",
  shop: "طلبات من ملصق محلك",
  replyRate: (n: number) => `نسبة الرد ${n}%`,
  missedTitle: "طلبات فاتتك",
  missedHint: "وصلتك ولم ترسل عليها عرضًا حتى انتهت. الرد السريع يرفع ترتيبك ويزيد اختيار العملاء لك.",
  missedMore: (n: number) => `و${counted("طلب آخر", String(n))}`,
  missedNone: "لم يفتك أي طلب في هذه الفترة.",
  closed: "أُغلق",
  expired: "انتهى",
  cancelled: "أُلغي",
  summaryToggle: "استلم ملخص الشهر",
  summaryHint: "في أول كل شهر يصلك ملخص الشهر الماضي على واتساب أو الإيميل وداخل التطبيق.",
  saved: "تم الحفظ",
  definitions:
    "الطلبات: ما وصلك في الشهر. شاهدتها: ما فتحته أو رددت عليه. رددت: ما أرسلت عليه عرضًا (الاعتذار لا يُحسب ردًا). اختاروك: عروضك التي كشف العميل رقمك فيها. سرعة الرد: الوسيط من وصول الطلب إلى عرضك. الترتيب: بعدد الطلبات التي رددت عليها ثم نسبة الرد، بين التجار النشطين في قسمك ببلدك.",
};

type Numbers = { received: number; seen: number; replied: number; chosen: number };

type Dict = typeof ar;

const en: Dict = {
  title: "Your performance report",
  subtitle: "Your open-market numbers for the month, in your country's time.",
  link: "Monthly report",
  current: "This month",
  previous: "Last month",
  headline: (r) =>
    r.received
      ? `${counted("request", String(r.received))} reached you. You saw ${r.seen}, replied to ${r.replied}, and customers chose you in ${r.chosen}.`
      : "No request reached you in this period.",
  received: "Requests received",
  seen: "Seen",
  replied: "Replied",
  chosen: "Chose you",
  speed: "Median reply time",
  minutes: (n) => (n ? `${n} min` : "under a minute"),
  rank: "Your rank in your category",
  rankOf: (rank, of) => `${rank} of ${of}`,
  rankIn: (name) => `in ${name}, in your country`,
  rankNone: "No other traders in your category to compare with yet.",
  shop: "Requests from your shop sticker",
  replyRate: (n) => `Reply rate ${n}%`,
  missedTitle: "Requests you missed",
  missedHint: "They reached you and ended without your offer. Replying fast raises your rank and gets you chosen more.",
  missedMore: (n) => `and ${n} more`,
  missedNone: "You missed no request in this period.",
  closed: "Closed",
  expired: "Expired",
  cancelled: "Cancelled",
  summaryToggle: "Receive the monthly summary",
  summaryHint: "At the start of each month you get last month's summary on WhatsApp or email and in the app.",
  saved: "Saved",
  definitions:
    "Requests: what reached you in the month. Seen: opened or answered. Replied: you sent an offer (declining is not a reply). Chose you: offers where the customer revealed your number. Reply time: the median from the request reaching you to your offer. Rank: by requests replied to, then reply rate, among active traders of your category in your country.",
};

export function useTraderReportCopy(): Dict {
  const { locale } = useI18n();
  return locale === "en" ? en : ar;
}
