/**
 * Copy around the motion scenes (home «مونترا في العمل», the power network,
 * the feature heroes): MSA Arabic + English, Latin digits. The words drawn
 * inside each scene live with the scene (lib/motion/scenes/*, ar + en) so
 * they load with its chunk only.
 */
"use client";

import { useI18n } from "./context";
import type { SceneName } from "@/lib/motion/registry";
import { arTraders } from "@/lib/i18n/plural";

interface Feature {
  tag: string;
  title: string;
  body: string;
  cta: string;
  /** What the animation shows, for screen readers. */
  alt: string;
}

const ar = {
  replay: "أعد تشغيل المشهد",
  live: {
    lowest: "أقل سعر",
    reached: (n: number) => `وصل طلبك إلى ${arTraders(n)}`,
    sending: "طلبك يصل الآن إلى تجار منطقتك",
    sent: "تم الإرسال",
    newCount: (n: number) => `${n} جديد`,
  },
  example: "مشهد توضيحي: الأسماء والأرقام داخل المشاهد أمثلة.",
  power: {
    title: "سوق المصاعد المفتوح في العالم العربي",
    lead: "طلب واحد يصل إلى عشرات الموردين.",
    primary: "أرسل طلبك الأول",
    secondary: "تعرّف على المناقصات",
    alt: "طلب يخرج من مشترٍ، يمر بمونترا، ويصل إلى تجار وفنيين وشركات ومصانع، ثم تعود العروض إليه.",
    statsLabel: "أرقام مونترا الآن",
    stats: { products: "منتج في الكتالوج", categories: "تصنيف رئيسي", brands: "ماركة نورّدها", governorates: "محافظة نوصّل إليها" },
  },
  showcase: {
    title: "مونترا في العمل",
    lead: "كل ميزة كما تعمل فعلًا، في ثوانٍ.",
  },
  features: {
    tenders: { tag: "المناقصات", title: "مناقصة كاملة، من القائمة إلى العقد", body: "عطاءات مختومة من شركات موثّقة، تُفتح معًا عند الموعد.", cta: "أنشئ مناقصة لمشروعك", alt: "تُنشر المناقصة، وتصل عطاءات مختومة من ست شركات، ثم تُفتح عند الموعد وتُرتب حسب القيمة، ويعتمد العميل الفائز." },
    market: { tag: "السوق المفتوح", title: "صوّر القطعة، ودع التجار يتنافسون", body: "العروض تصلك مرتبة من الأقل سعرًا.", cta: "أرسل طلبك لتجار منطقتك", alt: "صورة القطعة ورسالة صوتية، ثم يصل الطلب إلى تجار المنطقة، وتهبط العروض وتُرتب من الأقل سعرًا." },
    cabin: { tag: "استوديو مونترا", title: "صمّم كابينتك", body: "السعر يتغير مع كل اختيار.", cta: "ابدأ تصميم كابينتك", alt: "تغيير الجدران والأرضية والإضاءة يغيّر الكابينة والسعر، ثم الطلب من مصنع موثّق ومتابعة المراحل حتى الاستلام." },
    techs: { tag: "الفنيون والشركات", title: "فنيون موثّقون قرب مبناك", body: "قارن رسوم الزيارة وموعد الوصول.", cta: "اطلب فنيًا قريبًا", alt: "طلب عاجل يضيء الفنيين القريبين، وتصل عروض برسوم الزيارة، ويُرسم طريق الفني المختار." },
    bom: { tag: "قائمة المواد وحاسبة الأسعار", title: "من عدد الأدوار إلى قائمة المواد", body: "كميات وسعر تقديري في ثوانٍ.", cta: "احسب مواد مشروعك", alt: "المبنى يرتفع مع عدد الأدوار، ثم تتحول البيانات إلى قائمة مواد ونطاق سعر تقديري." },
    used: { tag: "سوق المستعمل", title: "بِع واشترِ المستعمل", body: "حالة واضحة لكل قطعة، وتواصل مباشر.", cta: "تصفّح سوق المستعمل", alt: "قطعة تنتقل من البائع إلى السوق بحالتها وسعرها، ثم إلى المشتري الذي يتواصل مع البائع." },
    ai: { tag: "مساعد مونترا الذكي", title: "مساعد ينفّذ طلبك", body: "جملة واحدة، وطلب جاهز لتأكيدك.", cta: "جرّب المساعد", alt: "يكتب المستخدم جملة، فيجهّز المساعد الطلب، ولا يُرسل شيء قبل تأكيده." },
    hero: { tag: "", title: "", body: "", cta: "", alt: "" },
  } satisfies Record<SceneName, Feature>,
};

type Copy = typeof ar;

const en: Copy = {
  replay: "Replay the scene",
  live: {
    lowest: "Lowest price",
    reached: (n: number) => `Your request reached ${n} traders`,
    sending: "Your request is reaching the traders of your area",
    sent: "Sent",
    newCount: (n: number) => `${n} new`,
  },
  example: "Illustrative scenes: names and numbers inside them are examples.",
  power: {
    title: "The open elevator market of the Arab world",
    lead: "One request reaches dozens of suppliers.",
    primary: "Send your first request",
    secondary: "Discover tenders",
    alt: "A request leaves a buyer, passes through Montra and reaches traders, technicians, companies and factories; their offers come back.",
    statsLabel: "Montra in numbers",
    stats: { products: "Products in the catalogue", categories: "Main categories", brands: "Brands we supply", governorates: "Governorates we deliver to" },
  },
  showcase: {
    title: "Montra at work",
    lead: "Every feature as it really works, in seconds.",
  },
  features: {
    tenders: { tag: "Tenders", title: "A full tender, from the list to the contract", body: "Sealed bids from verified companies, opened together at the deadline.", cta: "Create a tender for your project", alt: "The tender is published, six companies send sealed bids, they open at the deadline and rank by value, and the customer approves the winner." },
    market: { tag: "Open market", title: "Snap the part and let traders compete", body: "Offers arrive sorted from the lowest price.", cta: "Send your request to local traders", alt: "A photo and a voice note; the request reaches the area's traders and offers land, sorted from the lowest price." },
    cabin: { tag: "Montra Studio", title: "Design your cabin", body: "The price changes with every choice.", cta: "Start designing your cabin", alt: "Changing walls, floor and lighting changes the cabin and its price; then an order from a verified factory, followed to delivery." },
    techs: { tag: "Technicians and companies", title: "Verified technicians near your building", body: "Compare visit fees and arrival times.", cta: "Request a nearby technician", alt: "An urgent request lights the nearby technicians, visit-fee offers arrive and the chosen technician's route draws." },
    bom: { tag: "Bill of materials and price calculator", title: "From the number of floors to the bill of materials", body: "Quantities and an estimated price in seconds.", cta: "Calculate your project's materials", alt: "The building grows with the floors, then the data becomes a bill of materials and an estimated price range." },
    used: { tag: "Used market", title: "Buy and sell used parts", body: "A clear condition for every part, and direct contact.", cta: "Browse the used market", alt: "A part moves from the seller to the market with its condition and price, then to a buyer who contacts the seller." },
    ai: { tag: "Montra assistant", title: "An assistant that acts on your request", body: "One sentence, and an order ready for your confirmation.", cta: "Try the assistant", alt: "The user types one sentence, the assistant prepares the order, and nothing is sent before they confirm." },
    hero: { tag: "", title: "", body: "", cta: "", alt: "" },
  },
};

export const motionCopy = { ar, en };
export type MotionCopy = Copy;

export function useMotionCopy(): MotionCopy & { locale: "ar" | "en" } {
  const { locale } = useI18n();
  const l = locale === "en" ? "en" : "ar";
  return { ...(l === "en" ? en : ar), locale: l };
}
