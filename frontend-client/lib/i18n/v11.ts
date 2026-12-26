/**
 * Copy for the v11 quote cart on the storefront: the product page's two
 * quote actions, cart sections A/B, the batch quote screen, grouped «طلباتي»
 * rows and the batch page. Modern Standard Arabic plus English; digits are
 * always Latin. Its own file so it never collides with the other catalogs.
 */
"use client";

import { useI18n } from "./context";
import { arCount } from "./v2-count";

const enCount = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** «قطعة» after «من» (genitive): قطعة واحدة، قطعتين، 3 قطع، 11 قطعة. */
const arPiecesGen = (n: number) => arCount(n, ["قطعة واحدة", "قطعتين", "قطع", "قطعة", "قطعة"]);
const arPieces = (n: number) => arCount(n, ["قطعة واحدة", "قطعتان", "قطع", "قطعة", "قطعة"]);

const ar = {
  product: {
    askQuote: "اطلب عرض سعر",
    addToCart: "أضف للسلة",
    addedToQuote: "أُضيفت إلى طلب عرض السعر في سلتك",
    viewCart: "السلة",
    askQuoteFor: (name: string) => `اطلب عرض سعر: ${name}`,
    askWhatsApp: "اسأل عن السعر على واتساب",
    orWhatsApp: "أو اسأل عن السعر على واتساب",
    addToCartFor: (name: string) => `أضف للسلة: ${name}`,
  },
  cart: {
    buyTitle: "اشترِ من مونترا",
    buySub: "سعر نهائي، ودفع وتوصيل عبر مونترا.",
    quoteTitle: "اطلب عروض أسعار",
    quoteSub: "طلب واحد لكل هذه القطع، يصل إلى التجار المختصين. الطلب مجاني.",
    toQuote: "أضفها لطلب عرض السعر",
    toBuy: "اشترِها من مونترا",
    quoteOnly: "بعرض سعر فقط",
    pieces: arPieces,
    send: "أرسل طلب عرض السعر",
    checkoutOnlyA: "الدفع يشمل قسم «اشترِ من مونترا» فقط.",
    noBuyLines: "لا توجد قطع للشراء المباشر. أرسل طلب عرض السعر لتصلك عروض التجار.",
    movedToQuote: "نُقلت إلى طلب عرض السعر",
    movedToBuy: "نُقلت إلى الشراء من مونترا",
  },
  batch: {
    title: "طلب عرض سعر",
    sub: "تصل كل قطعة إلى تجارها المختصين، وتصلك العروض على كل قطعة. الطلب مجاني.",
    catalog: "من كتالوج مونترا",
    newOnly: "جديدة فقط",
    newOrUsed: "جديدة أو مستعملة",
    condition: "الحالة",
    quantity: "الكمية",
    less: "أنقص الكمية",
    more: "زِد الكمية",
    note: "ملاحظة (اختياري)",
    notePh: "المقاس، الموديل، المواصفات…",
    addPhotos: "أضف صورك",
    yourPhotos: "صورك",
    removePhoto: "احذف الصورة",
    remove: "احذف",
    change: "غيّر القطعة",
    removeLine: (name: string) => `احذف ${name}`,
    addFree: "أضف قطعة أخرى",
    freeTitle: "اسم القطعة",
    freeTitlePh: "مثال: باب كابينة 80 سم",
    freeNeed: "اكتب اسم القطعة أو أضف صورة.",
    freeLabel: "قطعة تكتبها بنفسك",
    voice: "رسالة صوتية للطلب كله (اختياري)",
    deliverTo: "مكان التسليم",
    send: (n: number) => `أرسل الطلب (${n})`,
    sending: "جارٍ الإرسال…",
    sent: "أُرسل طلبك إلى التجار",
    failed: "تعذّر إرسال الطلب. حاول مرة أخرى.",
    uploadFailed: "تعذّر رفع الصورة.",
    max: (n: number) => `الحد الأقصى ${n} قطعة في الطلب الواحد.`,
    emptyTitle: "لا توجد قطع في طلب عرض السعر",
    emptyBody: "أضف قطعًا إلى سلتك، ثم أرسلها كلها في طلب واحد.",
    toCart: "العودة إلى السلة",
    browse: "تصفّح القطع",
    signIn: "سجّل الدخول للإرسال",
    signedIn: "تم تسجيل الدخول",
    free: "الطلب مجاني. تصلك العروض عادةً خلال ساعات في أوقات العمل.",
    back: "السلة",
  },
  list: {
    batchTitle: (n: number) => `طلب من ${arPiecesGen(n)}`,
    inBatch: (n: number) => `ضمن طلب من ${arPiecesGen(n)}`,
    viewBatch: "اعرض الطلب كاملًا",
    yourNote: "ملاحظتك",
    fromCatalog: "من كتالوج مونترا",
  },
  detail: {
    title: "طلب عرض سعر بعدة قطع",
    sub: "لكل قطعة عروضها الخاصة. افتح القطعة لترى عروضها وتتواصل مع التاجر.",
    notFound: "لم نجد هذا الطلب",
    notFoundBody: "تأكد أنك مسجّل الدخول بالحساب الذي أرسل الطلب.",
    myRequests: "طلباتي",
    qty: (n: number) => `الكمية ${n}`,
  },
};

type Dict = {
  [S in keyof typeof ar]: { [K in keyof (typeof ar)[S]]: (typeof ar)[S][K] extends (...a: infer A) => string ? (...a: A) => string : string };
};

const en: Dict = {
  product: {
    askQuote: "Request a quote",
    addToCart: "Add to cart",
    addedToQuote: "Added to the quote request in your cart",
    viewCart: "Cart",
    askQuoteFor: (name) => `Request a quote: ${name}`,
    askWhatsApp: "Ask for the price on WhatsApp",
    orWhatsApp: "Or ask for the price on WhatsApp",
    addToCartFor: (name) => `Add to cart: ${name}`,
  },
  cart: {
    buyTitle: "Buy from Montra",
    buySub: "Final price, payment and delivery through Montra.",
    quoteTitle: "Request quotes",
    quoteSub: "One request for all these parts, sent to the traders who carry them. Free.",
    toQuote: "Add to the quote request",
    toBuy: "Buy it from Montra",
    quoteOnly: "Quote only",
    pieces: (n) => enCount(n, "part", "parts"),
    send: "Send the quote request",
    checkoutOnlyA: "Checkout covers «Buy from Montra» only.",
    noBuyLines: "Nothing to buy directly. Send the quote request and traders send you offers.",
    movedToQuote: "Moved to the quote request",
    movedToBuy: "Moved to buy from Montra",
  },
  batch: {
    title: "Quote request",
    sub: "Each part reaches the traders who carry it, and you get offers on each part. Free.",
    catalog: "From the Montra catalog",
    newOnly: "New only",
    newOrUsed: "New or used",
    condition: "Condition",
    quantity: "Quantity",
    less: "Decrease quantity",
    more: "Increase quantity",
    note: "Note (optional)",
    notePh: "Size, model, spec…",
    addPhotos: "Add your photos",
    yourPhotos: "Your photos",
    removePhoto: "Remove photo",
    remove: "Remove",
    change: "Change part",
    removeLine: (name) => `Remove ${name}`,
    addFree: "Add another part",
    freeTitle: "Part name",
    freeTitlePh: "e.g. 80 cm car door",
    freeNeed: "Type the part name or add a photo.",
    freeLabel: "A part you describe",
    voice: "Voice note for the whole request (optional)",
    deliverTo: "Deliver to",
    send: (n) => `Send the request (${n})`,
    sending: "Sending…",
    sent: "Your request was sent to traders",
    failed: "Could not send the request. Try again.",
    uploadFailed: "Could not upload the photo.",
    max: (n) => `Up to ${n} parts per request.`,
    emptyTitle: "No parts in the quote request",
    emptyBody: "Add parts to your cart, then send them all in one request.",
    toCart: "Back to the cart",
    browse: "Browse parts",
    signIn: "Sign in to send",
    signedIn: "Signed in",
    free: "Free. Offers usually arrive within hours during working time.",
    back: "Cart",
  },
  list: {
    batchTitle: (n) => `Request for ${enCount(n, "part", "parts")}`,
    inBatch: (n) => `Part of a ${n}-part request`,
    viewBatch: "View the whole request",
    yourNote: "Your note",
    fromCatalog: "From the Montra catalog",
  },
  detail: {
    title: "Multi-part quote request",
    sub: "Each part has its own offers. Open a part to see its offers and contact the trader.",
    notFound: "We could not find this request",
    notFoundBody: "Make sure you are signed in with the account that sent it.",
    myRequests: "My requests",
    qty: (n) => `Qty ${n}`,
  },
};

export const v11Copy = { ar, en };
export type V11Copy = Dict;

/** The v11 catalog in the visitor's language. */
export function useV11(): V11Copy & { ar: boolean; locale: "ar" | "en" } {
  const { locale } = useI18n();
  const dict = locale === "en" ? en : (ar as Dict);
  return { ...dict, ar: locale !== "en", locale: locale === "en" ? "en" : "ar" };
}
