/**
 * Copy of the public home page (v12: v11 data sections + the 2026-12 redesign): MSA Arabic + English, Latin digits.
 * Vocabulary follows what customers search for (قطع غيار مصاعد، أسعار، ماكينة،
 * كنترول، كابينة، مناقصات مصاعد، فني مصاعد). One job per section, each message
 * said once. The FAQ lives in lib/home/faq.ts (shared with the JSON-LD).
 */
"use client";

import { useI18n } from "./context";
import { arProducts, pluralAr } from "./plural";
import { useManagedMarket } from "@/components/providers/site-config-provider";

const ar = {
  hero: {
    /** Also the sign-in panel's line (components/auth/AuthShell). */
    badge: "سوق المصاعد، في مكان واحد",
    title: "كل ما يخص مصعدك، في مكان واحد",
    titleMark: "مصعدك",
    body: "اطلب مرة واحدة، وقارن عروض التجار والفنيين والشركات والمصانع، واختر.",
    askLabel: "اسأل مساعد مونترا",
    askPlaceholder: "اسأل مساعد مونترا، مثل: أحتاج كارت كنترول",
    askShort: "اسأل: كارت كنترول 8 وقفات بكم؟",
    ask: "اسأل",
    free: "الطلب مجاني للعملاء، بلا رسوم خدمة",
    need: "لا تعرف ما تحتاجه؟",
    join: "تاجر أو فني أو شركة؟ انضم كشريك",
    popular: "الأكثر طلبًا",
    scene: {
      label: "مشهد توضيحي: مصعد يتحرك في برج، وتصل إشعارات العروض.",
      offer: "وصلك عرض جديد",
      offerBy: "تاجر موثّق",
      tech: "فني قريب منك",
      techBy: "فني موثّق",
      cabin: "كابينتك في التصنيع",
      cabinBy: "مصنع موثّق",
    },
  },
  needs: {
    title: "ماذا تحتاج؟",
    part: "قطعة غيار",
    price: "سعر مصعد كامل",
    install: "تركيب مصعد",
    maint: "صيانة",
    inspect: "فني يكشف",
    tender: "مناقصة توريد أو تركيب",
    cabin: "صمّم كابينة",
    tools: "أدوات مجانية",
    inspectTitle: "معاينة وكشف على المصعد",
  },
  services: {
    title: "ماذا تحتاج اليوم؟",
    lead: "اختر خدمتك، وابدأ بضغطة واحدة.",
    market: { title: "قطعة غيار", body: "صوّرها أو اكتب اسمها، وتصلك أسعار التجار الموثّقين.", cta: "اطلب عرض سعر" },
    techs: { title: "فني أو شركة", body: "صف المشكلة، وتصلك عروض القريبين منك برسومهم.", cta: "اطلب فنيًّا أو شركة", ctaPhone: "أعطال وصيانة وتركيب", alt: "الدليل" },
    tenders: { title: "مشروع كامل", body: "اطرحه مرة واحدة، وتتنافس الشركات بعروض مختومة.", cta: "اطرح مناقصة" },
    cabin: { title: "كابينة جديدة", body: "صمّمها وشاهد سعرها، ويصنعها مصنع موثّق.", cta: "صمّم كابينتك", alt: "اطلب من يركّبها" },
  },
  directory: {
    eyebrow: "دليل الفنيين والشركات",
    title: "تصفّح الموثّقين قبل أن تطلب",
    body: "ابحث بالمحافظة والتخصص، وشاهد تقييمات كل فني وشركة قبل أن تختار.",
    cta: "تصفّح الدليل",
    kinds: ["فنيو صيانة وأعطال", "شركات تركيب وتوريد", "فنيو كبائن وديكور"],
    verified: "موثّق",
  },
  guide: {
    open: "افتح الدليل",
    enter: "ادخل المصعد",
    alt: "مصعد كامل من الداخل: غرفة الماكينة ولوحة التحكم والبئر والكابينة والحفرة",
    faults: "ابدأ من العطل",
    chain: "دائرة الأمان",
    visit: "زيارة الصيانة",
    other: "عطل آخر",
    owner: { title: "دليل صيانة المصاعد", lead: "كل جزء في المصعد: كيف يعمل، ولماذا يتعطل، وكيف تتأكد قبل أن تغيّره.", head: "مصعدك فيه مشكلة؟", body: "اختر ما تراه، وأجب بنعم أو لا حتى تصل إلى السبب." },
    technician: { title: "دليل الصيانة", lead: "", head: "المصعد كله ثلاثي الأبعاد", body: "شغّل كل جزء وفكّه، واعرف لماذا يتعطل وبأي ترتيب تفحصه." },
    company: { title: "دليل الصيانة لفنيي شركتك", lead: "", head: "المصعد كله ثلاثي الأبعاد", body: "عمل كل جزء وأعطاله وترتيب فحصه، جاهز لأي فني في فريقك." },
  },
  tools: {
    title: "أدوات مجانية تساعدك قبل أن تطلب",
    trade: { TECHNICIAN: "أدوات تساعدك في عملك", COMPANY: "أدوات تساعد شركتك" },
    lead: "احسب، وخطّط، وافهم العطل.",
    calc: { title: "حاسبة سعر المصعد", body: "أدخل عدد الأدوار والحمولة، واعرف التكلفة التقريبية.", cta: "احسب السعر" },
    bom: { title: "حوّل المواصفات إلى قائمة مكوّنات", body: "اكتب مواصفات المصعد، فتخرج لك قائمة مكوّنات تنزّلها Excel أو تحوّلها إلى مناقصة.", cta: "جرّب الأداة" },
    faults: { title: "أكواد الأعطال", body: "اكتب الكود الظاهر على الكنترول، واعرف معناه.", cta: "ابحث عن كود" },
  },
  used: {
    eyebrow: "سوق المستعمل",
    title: "بِع واشترِ قطع المصاعد المستعملة",
    points: ["أعلن عن قطعتك بالصور والحالة.", "تصفّح إعلانات البائعين وتواصل معهم.", "لم تجد ما تبحث عنه؟ انشر إعلان «مطلوب»."],
    cta: "تصفّح المستعمل",
    alt: "أضف إعلانك",
  },
  network: {
    title: "مونترا تربط مجال المصاعد كله",
    lead: "كل من يعمل في المصاعد أو يحتاجها، في شبكة واحدة.",
    hub: "مونترا",
    nodes: [
      ["صاحب مبنى أو اتحاد ملاك", "يحتاج قطعة، أو فنيًّا، أو مصعدًا جديدًا."],
      ["مقاول أو مطوّر", "يطرح مشروعه مناقصة ويقارن العروض."],
      ["شركة تركيب وصيانة", "تشتري القطع، وتنفّذ المشاريع."],
      ["فني مصاعد", "يشتري القطع، ويستقبل طلبات الأعطال."],
      ["تاجر ومورّد", "يسعّر الطلبات، ويبيع في المتجر."],
      ["مصنع كبائن", "يصنع الكبائن حسب تصميم العميل."],
    ] as Array<[string, string]>,
  },
  browse: {
    title: "كتالوج مونترا",
    lead: "قطع بأسعار معلنة، اطلبها مباشرة أو اطلب عرض سعر.",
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
  trust: {
    title: "يثق بنا التجار والعملاء",
    stats: { traders: "تاجر موثّق", providers: "فني وشركة موثّقون", products: "قطعة في المتجر", brands: "ماركة في الكتالوج" },
    statsLabel: "مونترا بالأرقام",
    clients: "جهات تعاملت معنا",
    rating: (n: number) => `من ${pluralAr(n, { one: "تقييم واحد", two: "تقييمين", few: "تقييمات", many: "تقييمًا", other: "تقييم" })}`,
  },
  projects: {
    title: "مشاريع تُنفَّذ عبر مونترا",
    lead: "من عمارة سكنية إلى مستشفى: اطرح مشروعك، وقارن عروض الشركات.",
    gallery: "معرض المشاريع",
    cta: "اطرح مشروعك",
    items: [
      ["res", "عمارات سكنية", "مصاعد ركاب للعمارات والأبراج السكنية."],
      ["com", "مبانٍ إدارية وتجارية", "مصاعد ركاب وبضائع للمولات والمكاتب."],
      ["hos", "مستشفيات وفنادق", "مصاعد أسرّة وخدمات بمواصفات خاصة."],
    ] as Array<["res" | "com" | "hos", string, string]>,
  },
  why: {
    title: "لماذا مونترا؟",
    lead: "ثقة قبل الطلب، ومكافأة بعده.",
    items: [
      ["warranty", "ضمان مونترا والمرتجعات", "اعرف ما يغطيه الضمان، وسياسة المرتجعات لمشتريات المتجر.", "تفاصيل الضمان", "لمشتريات المتجر"],
      ["rewards", "مكافآت و«هات زميلك»", "ادعُ زملاءك، واكسب مكافآت على صفقاتهم المؤكدة.", "اعرف المكافآت", "ادعُ زملاءك واكسب من صفقاتهم"],
      ["pro", "سعر خاص للموثّقين", "الفنيون والشركات الموثّقون يرون سعرًا خاصًا في المتجر.", "وثّق حسابك", "للفنيين والشركات"],
    ] as Array<["warranty" | "rewards" | "pro", string, string, string, string]>,
  },
  emergency: { title: "محتجز داخل المصعد الآن؟", body: "اضغط زر الإنذار داخل الكابينة، واتصل بالطوارئ." },
  partners: {
    title: "شركاء مونترا",
    lead: "لكل شريك مكانه، وطلبات تصله من عملاء حقيقيين.",
    trader: { tab: "تاجر", tag: "للتجار والموردين", title: "تصلك طلبات الأسعار في أقسامك", points: ["طلبات حسب أقسامك وبلدك", "أرسل عرضك من الموقع أو التطبيق", "صفحة موثّقة لمتجرك"], cta: "انضم كتاجر" },
    factory: { tab: "مصنع", tag: "لمصانع الكبائن", title: "طلبات كبائن بمواصفات كاملة", points: ["العميل يصمّم الكابينة قبل الطلب", "عربون 40٪ محجوز قبل التصنيع", "الباقي يُدفع عند التسليم"], cta: "انضم كمصنع" },
    company: { tab: "شركة", tag: "لشركات التركيب والصيانة", title: "مشاريع ومناقصات في منطقتك", points: ["ادخل مناقصات التوريد والتركيب", "أرسل عروضك وتابعها", "ملف موثّق وتقييمات تبني سمعتك"], cta: "سجّل شركتك" },
    tech: { tab: "فني", tag: "للفنيين", title: "أعطال وتركيبات قريبة منك", points: ["طلبات حسب منطقتك وتخصصك", "أرسل عرضك برسومك", "أكواد الأعطال وأدلة الصيانة في جيبك"], cta: "انضم كفني" },
  },
  app: {
    title: "مونترا في جيبك",
    lead: "تطبيقان: واحد للطلب، وواحد لإدارة عملك.",
    customerTitle: "تطبيق مونترا",
    customerBody: "للعملاء والفنيين: اطلب، تابع العروض، وافتح دليل الأعطال من موقع العمل.",
    customerShort: "للعملاء والفنيين",
    businessTitle: "مونترا للأعمال",
    businessBody: "للتجار والمصانع: صندوق واحد لكل الطلبات، ورد بسعرك في ثوانٍ.",
    businessShort: "للتجار والمصانع",
    download: "حمّل التطبيق",
    androidNote: "لأجهزة أندرويد",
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
    badge: "The elevator market, in one place",
    title: "Everything for your elevator, in one place",
    titleMark: "elevator",
    body: "Ask once, compare the offers of traders, technicians, companies and factories, and choose.",
    askLabel: "Ask Montra's assistant",
    askPlaceholder: "Ask Montra's assistant, e.g. I need a control board",
    askShort: "Ask: how much is an 8-stop control board?",
    ask: "Ask",
    free: "Free for customers, no service fees",
    need: "Not sure what you need?",
    join: "A trader, technician or company? Join as a partner",
    popular: "Most requested",
    scene: {
      label: "Illustration: an elevator moving in a tower while offer notifications arrive.",
      offer: "New offer received",
      offerBy: "Verified trader",
      tech: "Technician near you",
      techBy: "Verified technician",
      cabin: "Your cabin is in production",
      cabinBy: "Verified factory",
    },
  },
  needs: {
    title: "What do you need?",
    part: "Spare part",
    price: "Full elevator price",
    install: "Installation",
    maint: "Maintenance",
    inspect: "Inspection",
    tender: "Supply or install tender",
    cabin: "Design a cabin",
    tools: "Free tools",
    inspectTitle: "Elevator inspection",
  },
  services: {
    title: "What do you need today?",
    lead: "Pick your service and start in one tap.",
    market: { title: "Spare part", body: "Snap it or type its name and get prices from verified traders.", cta: "Request a quote" },
    techs: { title: "Technician or company", body: "Describe the problem and get offers from those near you, with their own fees.", cta: "Get a technician", ctaPhone: "Faults, maintenance, installation", alt: "Directory" },
    tenders: { title: "Whole project", body: "Post it once and companies compete with sealed bids.", cta: "Post a tender" },
    cabin: { title: "New cabin", body: "Design it, see its price, and a verified factory makes it.", cta: "Design your cabin", alt: "Request an installer" },
  },
  directory: {
    eyebrow: "Technicians and companies directory",
    title: "Browse the verified before you ask",
    body: "Search by area and specialty, and see each technician's and company's ratings before you choose.",
    cta: "Browse the directory",
    kinds: ["Maintenance and fault technicians", "Installation and supply companies", "Cabin and decor technicians"],
    verified: "Verified",
  },
  guide: {
    open: "Open the guide",
    enter: "Step into the lift",
    alt: "A whole lift from the inside: machine room, control panel, shaft, car and pit",
    faults: "Start from the fault",
    chain: "Safety chain",
    visit: "Maintenance visit",
    other: "Something else",
    owner: { title: "Lift maintenance guide", lead: "Every part of the lift: how it works, why it fails, and how to be sure before you replace it.", head: "Something wrong with your lift?", body: "Choose what you see, then answer yes or no until you reach the cause." },
    technician: { title: "Maintenance guide", lead: "", head: "The whole lift in 3D", body: "Run each part and take it apart: why it fails and in what order to check it." },
    company: { title: "Maintenance guide for your team", lead: "", head: "The whole lift in 3D", body: "How each part works, its faults and the order to check them, ready for any technician you have." },
  },
  tools: {
    title: "Free tools to help before you ask",
    trade: { TECHNICIAN: "Tools for your work", COMPANY: "Tools for your company" },
    lead: "Estimate, plan, and understand the fault.",
    calc: { title: "Elevator price calculator", body: "Enter the floors and the load, and get an approximate cost.", cta: "Estimate the price" },
    bom: { title: "Turn a spec into a bill of materials", body: "Type the elevator's spec and get a component list to download as Excel or turn into a tender.", cta: "Try the tool" },
    faults: { title: "Fault codes", body: "Type the code shown on the controller and see what it means.", cta: "Look up a code" },
  },
  used: {
    eyebrow: "Used market",
    title: "Buy and sell used elevator parts",
    points: ["List your part with photos and its condition.", "Browse sellers' listings and contact them.", "Can't find it? Post a «wanted» listing."],
    cta: "Browse used",
    alt: "Post a listing",
  },
  network: {
    title: "Montra connects the whole elevator trade",
    lead: "Everyone who works with elevators or needs one, in one network.",
    hub: "Montra",
    nodes: [
      ["Building owner or owners' union", "Needs a part, a technician, or a new elevator."],
      ["Contractor or developer", "Posts the project as a tender and compares offers."],
      ["Installation and maintenance company", "Buys parts and delivers projects."],
      ["Elevator technician", "Buys parts and receives fault requests."],
      ["Trader and supplier", "Prices requests and sells in the store."],
      ["Cabin factory", "Builds cabins to the customer's design."],
    ],
  },
  browse: {
    title: "Montra catalogue",
    lead: "Parts at listed prices: order directly or ask for a quote.",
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
  trust: {
    title: "Trusted by traders and customers",
    stats: { traders: "Verified traders", providers: "Verified technicians and companies", products: "Parts in the store", brands: "Brands in the catalogue" },
    statsLabel: "Montra in numbers",
    clients: "Organisations we've worked with",
    rating: (n: number) => `from ${n} reviews`,
  },
  projects: {
    title: "Projects delivered through Montra",
    lead: "From a residential building to a hospital: post your project and compare companies' offers.",
    gallery: "Projects gallery",
    cta: "Post your project",
    items: [
      ["res", "Residential buildings", "Passenger lifts for buildings and residential towers."],
      ["com", "Offices and retail", "Passenger and goods lifts for malls and offices."],
      ["hos", "Hospitals and hotels", "Bed and service lifts with special specs."],
    ],
  },
  why: {
    title: "Why Montra?",
    lead: "Trust before you ask, a reward after.",
    items: [
      ["warranty", "Montra warranty and returns", "See what the warranty covers and the returns policy for store purchases.", "Warranty details", "For store purchases"],
      ["rewards", "Rewards and «bring a colleague»", "Invite colleagues and earn rewards on their confirmed deals.", "See the rewards", "Invite colleagues and earn from their deals"],
      ["pro", "A special price for the verified", "Verified technicians and companies see a special price in the store.", "Verify your account", "For technicians and companies"],
    ],
  },
  emergency: { title: "Stuck in an elevator right now?", body: "Press the alarm button inside the cabin and call emergency services." },
  partners: {
    title: "Montra's partners",
    lead: "A place for every partner, and requests from real customers.",
    trader: { tab: "Trader", tag: "For traders and suppliers", title: "Quote requests in your categories", points: ["Requests matched to your categories and country", "Send offers from the website or the app", "A verified page for your shop"], cta: "Join as a trader" },
    factory: { tab: "Factory", tag: "For cabin factories", title: "Cabin orders with a full spec", points: ["The customer designs the cabin before ordering", "A 40% deposit is held before production", "The rest is paid on delivery"], cta: "Join as a factory" },
    company: { tab: "Company", tag: "For installation and maintenance companies", title: "Projects and tenders in your area", points: ["Bid on supply and installation tenders", "Send and follow your offers", "A verified profile and ratings that build your name"], cta: "Register your company" },
    tech: { tab: "Technician", tag: "For technicians", title: "Faults and installations near you", points: ["Requests matched to your area and specialty", "Send your offer with your own fee", "Fault codes and maintenance guides in your pocket"], cta: "Join as a technician" },
  },
  app: {
    title: "Montra in your pocket",
    lead: "Two apps: one to order, one to run your business.",
    customerTitle: "Montra app",
    customerBody: "For customers and technicians: order, follow the offers, and open the fault guide on site.",
    customerShort: "For customers and technicians",
    businessTitle: "Montra Business",
    businessBody: "For traders and factories: one inbox for every request, and your price in seconds.",
    businessShort: "For traders and factories",
    download: "Download the app",
    androidNote: "For Android phones",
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
 * the hero scene stops naming traders. Open mode keeps the copy above.
 */
const managed = {
  ar: { offerBy: "عرض موثّق" },
  en: { offerBy: "Verified offer" },
};

export function useHomeCopy(): HomeCopy & { locale: "ar" | "en"; ar: boolean } {
  const { locale } = useI18n();
  const isManaged = useManagedMarket();
  const l = locale === "en" ? "en" : "ar";
  const base = l === "en" ? en : ar;
  if (!isManaged) return { ...base, locale: l, ar: l === "ar" };
  return {
    ...base,
    hero: { ...base.hero, scene: { ...base.hero.scene, offerBy: managed[l].offerBy } },
    locale: l,
    ar: l === "ar",
  };
}
