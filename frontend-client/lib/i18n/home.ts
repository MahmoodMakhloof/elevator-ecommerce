/**
 * Copy of the public home page (v11): MSA Arabic + English, Latin digits.
 * Vocabulary follows what customers search for (قطع غيار مصاعد، أسعار، ماكينة،
 * كنترول، كابينة، مناقصات مصاعد، فني مصاعد). One job per section, each message
 * said once. The FAQ lives in lib/home/faq.ts (shared with the JSON-LD).
 */
"use client";

import { useI18n } from "./context";
import { arProducts } from "./plural";
import { useManagedMarket } from "@/components/providers/site-config-provider";

const ar = {
  hero: {
    title: "قطع غيار المصاعد بأفضل سعر، من تجار موثّقين",
    body: "اكتب القطعة التي تحتاجها أو صوّرها، فتصلك عروض أسعار من تجار موثّقين في بلدك. قارن بينها واختر الأنسب لك.",
    primary: "اطلب عروض أسعار",
    secondary: "انضم كتاجر",
    free: "الطلب مجاني للعملاء، بلا رسوم خدمة.",
    need: "لا تعرف ما تحتاجه؟ ابدأ من هنا",
    board: {
      label: "مثال: طلب عرض سعر يصل إلى التجار، فتصل ثلاثة عروض مختومة، ثم تُفتح ويظهر أفضل سعر.",
      part: "ماكينة جيرلس 630 كجم",
      city: "القاهرة",
      sealed: "3 عروض مختومة",
      opening: "تُفتح العروض",
      best: "أفضل سعر",
      sorted: "مرتبة من الأقل سعرًا",
      seal: "مختوم",
      verified: "موثّق",
      example: "مثال توضيحي",
      currency: "ج.م",
      traders: ["مؤسسة الرواد", "المصاعد الحديثة", "مخازن الشرق"],
    },
  },
  how: {
    title: "كيف تحصل على أفضل سعر؟",
    steps: [
      ["أرسل طلبك", "اكتب اسم القطعة أو صوّرها، وحدّد بلدك. يصل طلبك إلى التجار المختصين بها."],
      ["قارن العروض", "تصلك العروض بأسعارها وتقييمات أصحابها، مرتبة من الأقل سعرًا."],
      ["تواصل واشترِ", "اكشف رقم التاجر الذي تختاره، واتفق معه مباشرة على السعر والتوصيل."],
    ] as Array<[string, string]>,
    floors: "خطوات الطلب",
  },
  browse: {
    title: "تسوّق قطع غيار المصاعد",
    categories: "الأقسام",
    allCategories: "كل الأقسام",
    products: "منتجات مختارة",
    allProducts: "كل المنتجات",
    popular: "الأكثر بحثًا",
    brands: "الماركات",
    allBrands: "كل الماركات",
    items: (n: number) => arProducts(n),
    searches: [
      ["ماكينة", "ماكينة"],
      ["كنترول", "كنترول"],
      ["أبواب", "باب"],
      ["حبال جر", "حبال"],
      ["فرامل", "فرامل"],
      ["كابينة", "كابينة"],
    ] as Array<[string, string]>,
  },
  power: {
    title: "كل ما يحتاجه مصعدك في منصة واحدة",
    lead: "من طلب قطعة واحدة إلى مناقصة مشروع كامل.",
    market: { title: "السوق المفتوح", body: "صوّر القطعة أو اكتب اسمها، ودع التجار يتنافسون على السعر.", cta: "أرسل طلب عرض سعر" },
    tenders: { title: "مناقصات المصاعد", body: "لمشروعك الكامل: عطاءات مختومة من شركات موثّقة، تُفتح كلها معًا في الموعد الذي تحدده.", cta: "أنشئ مناقصة" },
    cabin: { title: "استوديو مونترا", body: "صمّم كابينة مصعدك بالأبعاد الثلاثية وشاهد سعرها. يصنعها مصنع موثّق، ويركّبها الفني الذي تختاره.", cta: "ابدأ التصميم", alt: "اطلب فني للتركيب" },
    used: { title: "سوق المستعمل", body: "بِع واشترِ قطعًا ومعدات مستعملة وفائض مخزون، بحالة واضحة لكل قطعة.", cta: "تصفّح المستعمل" },
    techs: { title: "فنيون وشركات موثّقون", body: "للتركيب والصيانة والإصلاح. يرسل كل فني عرضه برسومه، وتختار بنفسك. مونترا لا تنفّذ الأعمال.", cta: "اطلب عروض فنيين", alt: "دليل الفنيين" },
    guides: { title: "أدلة صيانة المصاعد", body: "افهم العطل قبل أن تطلب الفني: الأعراض، والأسباب المحتملة، ومتى تطلب المساعدة.", cta: "كل الأدلة" },
  },
  trust: {
    title: "يثق بنا التجار والعملاء",
    stats: { traders: "تاجر موثّق", providers: "فني وشركة موثّقون", products: "قطعة في المتجر", brands: "ماركة في الكتالوج" },
    statsLabel: "مونترا بالأرقام",
    clients: "جهات تعاملت معنا",
    rating: (n: number) => `من ${n} تقييم`,
  },
  traders: {
    title: "لديك محل قطع غيار أو مصنع كبائن؟",
    body: "انضم إلى مونترا، واستقبل طلبات عملاء جادّين في بلدك، وأرسل عروضك من الموقع أو التطبيق.",
    points: [
      "طلبات تصلك حسب أقسامك وبلدك",
      "مناقصات من شركات ومشاريع",
      "طلبات تصنيع الكبائن للمصانع",
      "صفحة موثّقة لمتجرك يراها العملاء",
    ],
    cta: "انضم كتاجر",
  },
  app: {
    title: "مونترا على هاتفك",
    body: "تابع طلباتك، ويصلك إشعار فور وصول عرض جديد. «مونترا» للعملاء، و«مونترا للأعمال» للتجار والمصانع والفنيين.",
    ios: "حمّل من App Store",
    android: "احصل عليه من Google Play",
    soon: "التطبيقان قريبًا على",
    and: "و",
  },
  faq: {
    title: "أسئلة شائعة",
    more: "لم تجد إجابتك؟",
    assistant: "اسأل مساعد مونترا",
    whatsapp: "راسلنا على واتساب",
    waMessage: "أحتاج مساعدة بخصوص مصعد",
  },
};

type Copy = typeof ar;

const en: Copy = {
  hero: {
    title: "Elevator parts at the best price, from verified traders",
    body: "Describe or snap the part you need and get quotes from verified traders in your country. Compare them and pick the one that suits you.",
    primary: "Request quotes",
    secondary: "Join as a trader",
    free: "Free for customers, no service fees.",
    need: "Not sure what you need? Start here",
    board: {
      label: "Example: a quote request reaches traders, three sealed offers arrive, then they open and the best price shows.",
      part: "Gearless machine 630 kg",
      city: "Cairo",
      sealed: "3 sealed offers",
      opening: "Offers opening",
      best: "Best price",
      sorted: "Sorted from the lowest price",
      seal: "Sealed",
      verified: "Verified",
      example: "Illustrative example",
      currency: "EGP",
      traders: ["Pioneers Trading", "Modern Lifts Store", "East Depots"],
    },
  },
  how: {
    title: "How do you get the best price?",
    steps: [
      ["Send your request", "Name or photograph the part and pick your country. Your request reaches the traders who sell it."],
      ["Compare offers", "Offers arrive with their prices and the traders' ratings, sorted from the lowest price."],
      ["Contact and buy", "Reveal the number of the trader you choose and agree on price and delivery directly."],
    ],
    floors: "Request steps",
  },
  browse: {
    title: "Shop elevator spare parts",
    categories: "Categories",
    allCategories: "All categories",
    products: "Featured products",
    allProducts: "All products",
    popular: "Popular searches",
    brands: "Brands",
    allBrands: "All brands",
    items: (n: number) => `${n} products`,
    searches: [
      ["Machine", "ماكينة"],
      ["Controller", "كنترول"],
      ["Doors", "باب"],
      ["Ropes", "حبال"],
      ["Brakes", "فرامل"],
      ["Cabin", "كابينة"],
    ],
  },
  power: {
    title: "Everything your elevator needs, on one platform",
    lead: "From one part request to a whole project tender.",
    market: { title: "Open market", body: "Snap the part or type its name and let traders compete on price.", cta: "Send a quote request" },
    tenders: { title: "Elevator tenders", body: "For a whole project: sealed bids from verified companies, all opened together at the deadline you set.", cta: "Create a tender" },
    cabin: { title: "Montra Studio", body: "Design your elevator cabin in 3D and see its price. A verified factory makes it and the technician you choose installs it.", cta: "Start designing", alt: "Request an installer" },
    used: { title: "Used market", body: "Buy and sell used parts, equipment and surplus stock, with a clear condition for every item.", cta: "Browse used" },
    techs: { title: "Verified technicians and companies", body: "For installation, maintenance and repair. Each technician sends an offer with their own fee and you choose. Montra does not do the work.", cta: "Get technician offers", alt: "Technician directory" },
    guides: { title: "Elevator maintenance guides", body: "Understand the fault before you call a technician: symptoms, likely causes and when to ask for help.", cta: "All guides" },
  },
  trust: {
    title: "Trusted by traders and customers",
    stats: { traders: "Verified traders", providers: "Verified technicians and companies", products: "Parts in the store", brands: "Brands in the catalogue" },
    statsLabel: "Montra in numbers",
    clients: "Organisations we've worked with",
    rating: (n: number) => `from ${n} reviews`,
  },
  traders: {
    title: "Do you run a parts shop or a cabin factory?",
    body: "Join Montra, receive requests from serious customers in your country, and send offers from the website or the app.",
    points: [
      "Requests matched to your categories and country",
      "Tenders from companies and projects",
      "Cabin manufacturing requests for factories",
      "A verified public page for your shop",
    ],
    cta: "Join as a trader",
  },
  app: {
    title: "Montra on your phone",
    body: "Follow your requests and get notified the moment a new offer arrives. «Montra» for customers, «Montra Business» for traders, factories and technicians.",
    ios: "Download on the App Store",
    android: "Get it on Google Play",
    soon: "Both apps are coming soon to",
    and: "and",
  },
  faq: {
    title: "Frequently asked questions",
    more: "Didn't find your answer?",
    assistant: "Ask Montra's assistant",
    whatsapp: "Message us on WhatsApp",
    waMessage: "I need help with an elevator",
  },
};

export const homeCopy = { ar, en };
export type HomeCopy = Copy;

/**
 * Managed market (customers never see suppliers; admin switch `market.mode`):
 * the steps and the hero demo stop promising direct contact and stop naming
 * traders. Open mode keeps the copy above.
 */
const managed = {
  ar: {
    step: ["مونترا تتابع طلبك", "مونترا تختار لك أفضل عرض من تجار موثّقين وتتابع طلبك حتى التسليم."] as [string, string],
    compare: ["قارن العروض", "تصلك العروض بأسعارها، مرتبة من الأقل سعرًا."] as [string, string],
    traders: ["عرض 1", "عرض 2", "عرض 3"],
  },
  en: {
    step: ["Montra follows your order", "Montra picks the best offer for you from verified traders and follows your order until delivery."] as [string, string],
    compare: ["Compare offers", "Offers arrive with their prices, sorted from the lowest price."] as [string, string],
    traders: ["Offer 1", "Offer 2", "Offer 3"],
  },
};

export function useHomeCopy(): HomeCopy & { locale: "ar" | "en"; ar: boolean } {
  const { locale } = useI18n();
  const isManaged = useManagedMarket();
  const l = locale === "en" ? "en" : "ar";
  const base = l === "en" ? en : ar;
  if (!isManaged) return { ...base, locale: l, ar: l === "ar" };
  const m = managed[l];
  return {
    ...base,
    hero: { ...base.hero, board: { ...base.hero.board, traders: m.traders } },
    how: { ...base.how, steps: [base.how.steps[0], m.compare, m.step] },
    locale: l,
    ar: l === "ar",
  };
}
