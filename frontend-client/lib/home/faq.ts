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
      ar: "صمّم كابينتك في استوديو الكابينة وشاهد سعرها، ثم اطلبها من مصنع موثّق. المصنع يصنعها ويشحنها، ويركّبها الفني الذي تختاره.",
      en: "Design your cabin in the Cabin Studio and see its price, then order it from a verified factory. The factory makes and ships it, and the technician you choose installs it.",
    },
    link: { href: "/studio", ar: "استوديو الكابينة", en: "Cabin Studio" },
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
