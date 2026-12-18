/**
 * The home page FAQ (MSA Arabic + English). Pure data, shared by the visible
 * accordion (components/home/v11/FaqSection) and the FAQPage JSON-LD that
 * app/page.tsx renders on the server, so the two can never drift apart.
 *
 * Year-1 truth (owner): Montra does not install or maintain anything; verified
 * technicians and companies send offers with their own fees; cabins are made by
 * the factory and installed by the customer's technician; no service fees for
 * customers.
 */
export interface FaqEntry {
  id: string;
  q: { ar: string; en: string };
  a: { ar: string; en: string };
  /** Optional follow-up link shown under the visible answer (not in JSON-LD). */
  link?: { href: string; ar: string; en: string };
}

export const HOME_FAQ: FaqEntry[] = [
  {
    id: "free",
    q: { ar: "هل طلب عروض الأسعار مجاني؟", en: "Is requesting quotes free?" },
    a: {
      ar: "نعم. الطلب مجاني للعملاء، ولا تضيف مونترا أي رسوم خدمة. تدفع ثمن القطعة للتاجر الذي تختاره مباشرة.",
      en: "Yes. Requests are free for customers and Montra adds no service fee. You pay for the part directly to the trader you choose.",
    },
  },
  {
    id: "prices",
    q: { ar: "كيف أعرف أسعار قطع غيار المصاعد؟", en: "How do I find elevator part prices?" },
    a: {
      ar: "تختلف الأسعار حسب الماركة والمواصفات. أرسل طلبًا واحدًا لتصلك أسعار حالية من عدة تجار، أو تصفّح أسعار القطع المعروضة في المتجر.",
      en: "Prices depend on the brand and specification. Send one request to get current prices from several traders, or browse the parts listed in the store.",
    },
    link: { href: "/prices", ar: "أسعار قطع المصاعد", en: "Elevator part prices" },
  },
  {
    id: "verified",
    q: { ar: "كيف أعرف أن التاجر موثوق؟", en: "How do I know a trader is trustworthy?" },
    a: {
      ar: "تظهر شارة «موثّق» بعد مراجعة بيانات التاجر، ويقيّمه العملاء بعد التعامل معه، فترى تقييمه قبل أن تختاره.",
      en: "The «verified» badge appears after we review the trader's details, and customers rate a trader after dealing with them, so you see the rating before you choose.",
    },
  },
  {
    id: "install",
    q: { ar: "هل تركّب مونترا المصاعد أو تصونها؟", en: "Does Montra install or maintain elevators?" },
    a: {
      ar: "لا. مونترا سوق يجمعك بالتجار والفنيين والشركات. يرسل الفنيون والشركات الموثّقون عروضهم برسومهم، وأنت تختار من تتعامل معه.",
      en: "No. Montra is a marketplace that connects you with traders, technicians and companies. Verified technicians and companies send offers with their own fees, and you choose who to work with.",
    },
    link: { href: "/technicians", ar: "دليل الفنيين والشركات", en: "Technician directory" },
  },
  {
    id: "tender",
    q: { ar: "ما الفرق بين طلب عرض السعر والمناقصة؟", en: "What is the difference between a quote request and a tender?" },
    a: {
      ar: "طلب عرض السعر لقطعة أو أكثر، وتصلك العروض فور إرسالها. المناقصة لمشروع كامل: تصل العطاءات مختومة، ولا تُفتح إلا معًا في الموعد الذي تحدده.",
      en: "A quote request is for one or more parts, and offers arrive as soon as traders send them. A tender is for a whole project: bids arrive sealed and only open together at the deadline you set.",
    },
  },
  {
    id: "cabin",
    q: { ar: "كيف أطلب كابينة مصعد؟", en: "How do I order an elevator cabin?" },
    a: {
      ar: "صمّم كابينتك في استوديو مونترا وشاهد سعرها، ثم اطلبها من مصنع موثّق. المصنع يصنعها ويشحنها، ويركّبها الفني الذي تختاره.",
      en: "Design your cabin in Montra Studio and see its price, then order it from a verified factory. The factory makes and ships it, and the technician you choose installs it.",
    },
    link: { href: "/studio", ar: "استوديو مونترا", en: "Montra Studio" },
  },
  {
    id: "join",
    q: { ar: "كيف أنضم كتاجر أو مصنع؟", en: "How do I join as a trader or a factory?" },
    a: {
      ar: "سجّل من صفحة «انضم إلينا» وحدّد أقسامك وبلدك. بعد التوثيق تصلك طلبات العملاء، وترسل عروضك من الموقع أو من التطبيق.",
      en: "Sign up on the «Join us» page and choose your categories and country. Once verified, customer requests reach you and you send offers from the website or the app.",
    },
    link: { href: "/join", ar: "انضم إلينا", en: "Join us" },
  },
];

/**
 * Managed market (admin switch `market.mode`): customers never see suppliers
 * and never deal with one directly, so these answers speak of Montra instead.
 * Entries not listed read the same in both modes.
 */
const MANAGED_ANSWERS: Record<string, { ar: string; en: string }> = {
  free: {
    ar: "نعم. الطلب مجاني للعملاء، ولا تضيف مونترا أي رسوم خدمة. تتعامل مع مونترا في العرض والدفع والمتابعة حتى التسليم.",
    en: "Yes. Requests are free for customers and Montra adds no service fee. You deal with Montra for the offer, the payment and the follow-up until delivery.",
  },
  prices: {
    ar: "تختلف الأسعار حسب الماركة والمواصفات. أرسل طلبًا واحدًا فتصلك من مونترا أسعار حالية مختارة من تجار موثّقين، أو تصفّح أسعار القطع المعروضة في المتجر.",
    en: "Prices depend on the brand and specification. Send one request and Montra brings you current prices selected from verified traders, or browse the parts listed in the store.",
  },
  verified: {
    ar: "تراجع مونترا بيانات كل تاجر قبل توثيقه، وتختار لك العرض الأنسب من الموثّقين فقط، وتتابع طلبك حتى يصلك.",
    en: "Montra reviews each trader's details before verifying them, picks the best offer for you from verified traders only, and follows your order until it reaches you.",
  },
  install: {
    ar: "لا. مونترا سوق يجمعك بالتجار والفنيين والشركات. يرسل الفنيون والشركات الموثّقون عروضهم برسومهم، وتساعدك مونترا على اختيار الأنسب وتتابع الطلب معك.",
    en: "No. Montra is a marketplace that connects you with traders, technicians and companies. Verified technicians and companies send offers with their own fees, and Montra helps you pick the right one and follows the request with you.",
  },
  guarantee: {
    ar: "تتحمّل مونترا مسؤولية ما يجري عبرها: طلبات المتجر (إرجاع واستبدال)، وعربون الكابينة المحفوظ في ضمان حتى التسليم، وتتابع معك كل طلب تقدّمه عبر مونترا حتى يكتمل. وتتلقى مونترا بلاغاتك عن أي إساءة.",
    en: "Montra stands behind what happens through it: store orders (returns and exchanges), the cabin deposit held in escrow until delivery, and every request you make through Montra until it is complete. Montra also takes your reports of any abuse.",
  },
};

/** The home FAQ for the active market mode (the visible accordion and the JSON-LD both call this). */
export function homeFaq(managed: boolean): FaqEntry[] {
  if (!managed) return HOME_FAQ;
  return HOME_FAQ.map((e) => (MANAGED_ANSWERS[e.id] ? { ...e, a: MANAGED_ANSWERS[e.id] } : e));
}

/** Managed-mode answers by id, for the other FAQ lists that reuse these entries. */
export function managedAnswer(id: string): { ar: string; en: string } | undefined {
  return MANAGED_ANSWERS[id];
}

/** schema.org FAQPage for the Arabic (canonical, indexed) page. */
export function faqJsonLd(entries: FaqEntry[] = HOME_FAQ) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: "ar",
    mainEntity: entries.map((e) => ({
      "@type": "Question",
      name: e.q.ar,
      acceptedAnswer: { "@type": "Answer", text: e.a.ar },
    })),
  };
}
