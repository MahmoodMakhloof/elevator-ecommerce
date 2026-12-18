/**
 * «كيف يعمل» FAQ (MSA Arabic + English). Pure data, shared by the visible
 * accordion and the FAQPage JSON-LD on the server page, so they never drift.
 *
 * Starts from the home FAQ (same year-1 truths) and adds the two questions this
 * page has to answer plainly: what Montra guarantees and what it does not, and
 * whether the journeys can be combined.
 */
import { homeFaq, managedAnswer, type FaqEntry } from "@/lib/home/faq";

const EXTRA: FaqEntry[] = [
  {
    id: "guarantee",
    q: { ar: "ما الذي تضمنه مونترا وما الذي لا تضمنه؟", en: "What does Montra guarantee, and what does it not?" },
    a: {
      ar: "تتحمّل مونترا مسؤولية ما يجري عبرها: طلبات المتجر (إرجاع واستبدال)، وعربون الكابينة المحفوظ في ضمان حتى التسليم. أما الاتفاق الذي تعقده مع تاجر أو فني أو شركة بعد كشف رقمه فهو بينك وبينه، وتساعدك مونترا على اختيار الأنسب بالتوثيق والتقييمات، وتتلقى بلاغاتك عن أي إساءة.",
      en: "Montra stands behind what happens through it: store orders (returns and exchanges) and the cabin deposit, which is held in escrow until delivery. A deal you make with a trader, technician or company after revealing their number is between you and them; Montra helps you choose with verification and ratings, and takes your reports of any abuse.",
    },
    link: { href: "/warranty", ar: "تفاصيل الضمان والإرجاع", en: "Guarantee and returns details" },
  },
  {
    id: "combine",
    q: { ar: "هل أستطيع الجمع بين أكثر من طريقة؟", en: "Can I combine more than one way?" },
    a: {
      ar: "نعم. تشتري القطع المسعّرة من المتجر، وتضيف القطع التي بلا سعر إلى السلة نفسها فتُرسل كلها في طلب عروض أسعار واحد، وتطلب فنيًا لتركيبها، وتنشئ مناقصة لمشروعك الكبير.",
      en: "Yes. Buy priced parts from the store, add parts without a price to the same cart and send them together as one quote request, ask for a technician to install them, and open a tender for a larger project.",
    },
  },
];

const HOW_IDS = ["free", "verified", "install", "tender", "cabin", "join"];

/** The «كيف يعمل» FAQ for the active market mode (visible accordion and JSON-LD share it). */
export function howFaq(managed: boolean): FaqEntry[] {
  return [
    // The home FAQ's «free», «verified», «install», «tender», «cabin», «join».
    ...homeFaq(managed).filter((e) => HOW_IDS.includes(e.id)),
    ...EXTRA.map((e) => {
      const m = managed ? managedAnswer(e.id) : undefined;
      return m ? { ...e, a: m } : e;
    }),
  ];
}

export const HOW_FAQ: FaqEntry[] = howFaq(false);
