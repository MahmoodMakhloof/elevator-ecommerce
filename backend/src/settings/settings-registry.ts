/**
 * The single source of truth for every admin-editable setting — every business
 * decision (rates, durations, limits, fees, profit switches) is a key here,
 * never a constant in a service. Inventory and conventions: docs/SETTINGS.md.
 *
 * Adding a knob is one entry in SETTINGS_REGISTRY:
 *   key, store, type, domain, label (Arabic, MSA), description (Arabic, MSA),
 *   labelEn, descriptionEn, defaultValue, min/max for numbers, and
 *   `profitSwitch: true` when turning it on makes Montra charge someone.
 * The unified admin screen («الإعدادات») renders, groups (by `domain`),
 * searches and validates it from here; settings-registry.spec.ts fails the
 * build when a key is missing a translation, a group or an in-bounds default.
 *
 * Compatibility: the older shape (`tab` + Arabic `label`/`description` only)
 * still compiles — `tab` maps to a domain through TAB_DOMAIN — but the spec
 * requires the English texts, so add them when you append a key.
 *
 * Code reads a value with SettingsFacadeService.getValues (or the small
 * readers in settings-reader.ts); a stored value wins, otherwise the
 * `defaultValue` below. Keep the default identical to the behaviour you are
 * replacing.
 */

import { validateFeesByCountry } from "../tenders/tender-policy";
import { validateSafetyPolicy } from "../used-market/used-policy";

/** Which table physically holds the value. */
export type SettingStore = "company" | "system";

/** Drives the admin input widget AND the save-time validation. */
export type SettingType =
  | "text"
  | "textarea"
  | "email"
  | "url"
  | "phone"
  | "image"
  | "number"
  /** "1" / "0" — rendered as an on/off switch. */
  | "boolean"
  /** One of `options[].value`. */
  | "select"
  /** A JSON document (validated as parseable JSON on save). */
  | "json";

/** The ten business domains of the reorganised platform (docs/SETTINGS.md). */
export type SettingDomain =
  | "identity"
  | "catalog"
  | "store"
  | "markets"
  | "services"
  | "cabin"
  | "projects"
  | "money"
  | "communication"
  | "platform";

export interface SettingOption {
  value: string;
  labelAr: string;
  labelEn: string;
}

export interface SettingDefinition {
  key: string;
  store: SettingStore;
  type: SettingType;
  /** Business domain the key is grouped under. Optional only for old-shape entries (derived from `tab`). */
  domain?: SettingDomain;
  /** Legacy tab of the tabbed settings screen; optional for new keys. */
  tab?: SettingTabId;
  /** Arabic (MSA) label shown in the admin UI. */
  label: string;
  /** Arabic (MSA) help text under the input. */
  description?: string;
  /** English label. */
  labelEn?: string;
  /** English help text. */
  descriptionEn?: string;
  placeholder?: string;
  /** Exposed anonymously through GET /public/site-config. */
  isPublic?: boolean;
  defaultValue?: string;
  /** Inclusive bounds for type "number" (checked on save). */
  min?: number;
  max?: number;
  /** Choices for type "select". */
  options?: SettingOption[];
  /**
   * A profit switch: turning it on makes Montra charge someone (supply side).
   * Year-1 policy: every profit switch ships OFF (its default is the off value).
   */
  profitSwitch?: boolean;
  /** The value meaning "not charging" for a profit switch (default "0"). */
  profitOffValue?: string;
  /**
   * Edited on a specialised admin page (a structured editor). The unified
   * screen shows the value read-only and links here; the facade refuses writes.
   */
  adminHref?: string;
  /** Legacy environment variable still honoured when no value is stored. */
  envFallback?: string;
  /** Extra save-time check (after the type check); returns an Arabic error or null. */
  validate?: (value: string) => string | null;
}

export type SettingTabId = "contact" | "company" | "services" | "pro" | "tenders" | "usedMarket" | "analytics";

export interface SettingTabDefinition {
  id: SettingTabId;
  label: string;
  description: string;
}

/** Tabs of the older tabbed settings screen (kept: the screen still renders them). */
export const SETTING_TABS: SettingTabDefinition[] = [
  {
    id: "contact",
    label: "التواصل والسوشيال",
    description:
      "البيانات التي تظهر للعملاء في الموقع: أرقام الهاتف وواتساب والبريد والعنوان وحسابات التواصل الاجتماعي.",
  },
  {
    id: "company",
    label: "بيانات الشركة",
    description:
      "اسم الشركة وشعارها وبياناتها الرسمية، وتظهر على الفواتير وأذون التسليم وفي نتائج البحث.",
  },
  {
    id: "services",
    label: "الخدمات والمعاينات",
    description:
      "أسعار المعاينة لكل نوع خدمة (تظهر للعملاء وقت الحجز)، ونسبة المقدم المطلوبة لبدء التنفيذ، ورقم الطوارئ.",
  },
  {
    id: "pro",
    label: "أسعار الفنيين والشركات",
    description:
      "خصم للفنيين والشركات الموثّقين على منتجات المتجر، تتحمّله مونترا بالتنازل عن جزء من عمولتها. لا يتغيّر ما يُدفع للمورّدين، ولا يُطبَّق على السوق المفتوح.",
  },
  {
    id: "tenders",
    label: "المناقصات",
    description:
      "رسوم إنشاء المناقصة (يدفعها العميل لنشرها) ورسوم الدخول (تدفعها الشركة لرؤية الملف الكامل وتقديم عرضها)، ومدة المناقصة المسموح بها. الرسوم الثابتة بالجنيه المصري لمصر؛ والدول الأخرى بعملتها في خانة «الرسوم حسب الدولة».",
  },
  {
    id: "usedMarket",
    label: "سوق المستعمل",
    description:
      "إعلانات المعدات والقطع المستعملة وفائض المخزون: أي حساب يبيع ويشتري دون توثيق، ومونترا ليست طرفًا في البيع. هنا مدة الإعلان، وحدود منع الإزعاج، وسياسة قطع الأمان، والإعلانات المميزة (لاحقًا). الأقسام تُدار من صفحة «سوق المستعمل».",
  },
  {
    id: "analytics",
    label: "تتبّع الاستخدام",
    description:
      "أحداث الاستخدام التي تغذّي صفحة «المؤشرات» (الصفقات المؤكدة أسبوعيًا، ومسار كل سوق، والمستخدمون النشطون). لا تُسجَّل أرقام هواتف ولا بريد ولا نصوص حرّة. انظر docs/ANALYTICS.md.",
  },
];

export interface SettingDomainDefinition {
  id: SettingDomain;
  labelAr: string;
  labelEn: string;
  descriptionAr: string;
  descriptionEn: string;
}

/** Display order of the unified settings screen. */
export const SETTING_DOMAINS: SettingDomainDefinition[] = [
  {
    id: "platform",
    labelAr: "المنصة",
    labelEn: "Platform",
    descriptionAr: "بيانات الشركة والموقع ووسائل التواصل العامة، وتتبّع الاستخدام، وحدود الإشراف العامة.",
    descriptionEn: "Company and site details, public contact channels, usage tracking and platform-wide moderation limits.",
  },
  {
    id: "identity",
    labelAr: "الهوية والحسابات",
    labelEn: "Identity & accounts",
    descriptionAr: "قواعد الحسابات والتوثيق والثقة بالعملاء.",
    descriptionEn: "Account, verification and customer-trust rules.",
  },
  {
    id: "catalog",
    labelAr: "الكتالوج",
    labelEn: "Catalog",
    descriptionAr: "قواعد الأصناف والعروض المنشورة في الكتالوج.",
    descriptionEn: "Rules for items and catalog listings.",
  },
  {
    id: "store",
    labelAr: "المتجر",
    labelEn: "Store",
    descriptionAr: "عمولات المتجر وهوامشه، والشحن، والإسناد إلى التجار، والإرجاع، والولاء، وأسعار الفنيين.",
    descriptionEn: "Store commissions and margins, shipping, trader assignment, returns, loyalty and pro prices.",
  },
  {
    id: "markets",
    labelAr: "الأسواق",
    labelEn: "Markets",
    descriptionAr: "السوق المفتوح (طلبات القطع وعروض التجار) وسوق المستعمل.",
    descriptionEn: "The open market (part requests and trader offers) and the used market.",
  },
  {
    id: "services",
    labelAr: "الخدمات",
    labelEn: "Services",
    descriptionAr: "مقدمو الخدمات وطلبات الخدمة وعقود الصيانة وأسعار المعاينة.",
    descriptionEn: "Service providers, service jobs, maintenance contracts and inspection fees.",
  },
  {
    id: "cabin",
    labelAr: "الكبائن",
    labelEn: "Cabins",
    descriptionAr: "تصميم الكبائن وطلبات تصنيعها وإسنادها إلى المصانع.",
    descriptionEn: "Cabin design, manufacturing orders and factory assignment.",
  },
  {
    id: "projects",
    labelAr: "المشاريع والمناقصات",
    labelEn: "Projects & tenders",
    descriptionAr: "المشاريع وعروض أسعارها، والمناقصات، وحاسبة أسعار المصاعد.",
    descriptionEn: "Projects and their quotes, tenders and the elevator price calculator.",
  },
  {
    id: "money",
    labelAr: "المال والمدفوعات",
    labelEn: "Money & payments",
    descriptionAr: "العربون، والمحفظة، والحد الائتماني، وحساب المنصة البنكي.",
    descriptionEn: "Deposits, wallet, credit limits and the platform bank account.",
  },
  {
    id: "communication",
    labelAr: "التواصل والإشعارات",
    labelEn: "Communication & notifications",
    descriptionAr: "قنوات الإشعارات ومواعيدها (واتساب والتنبيهات).",
    descriptionEn: "Notification channels and timing (WhatsApp and push).",
  },
];

/** Adapter for old-shape entries that only carry a `tab`. */
export const TAB_DOMAIN: Record<SettingTabId, SettingDomain> = {
  contact: "platform",
  company: "platform",
  services: "services",
  pro: "store",
  tenders: "projects",
  usedMarket: "markets",
  analytics: "platform",
};

/**
 * Egyptian-friendly phone shape: digits, spaces, dashes and an optional +.
 * Deliberately loose — admins paste numbers in many shapes and a strict
 * pattern here blocks a real number more often than it catches a typo.
 */
const PHONE_PATTERN = /^\+?[\d\s()-]{7,20}$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s.]+\.[^@\s]+$/;

/** Fraction-valued rates (0.03 = 3%) keep their stored semantics; these bounds go with them. */
const FRACTION = { min: 0, max: 1 } as const;

export const SETTINGS_REGISTRY: SettingDefinition[] = [
  // ================================================================ platform
  // ---------------------------------------------------------------- contact
  {
    key: "contact.phonePrimary",
    store: "company",
    type: "phone",
    tab: "contact",
    domain: "platform",
    label: "هاتف المبيعات",
    description: "الرقم الأساسي الذي يظهر في تذييل الموقع وعلى الفواتير.",
    labelEn: "Sales phone",
    descriptionEn: "Main number shown in the site footer and on invoices.",
    placeholder: "+20 100 000 0000",
    isPublic: true,
  },
  {
    key: "contact.phoneSecondary",
    store: "company",
    type: "phone",
    tab: "contact",
    domain: "platform",
    label: "هاتف إضافي",
    description: "اختياري: رقم ثانٍ لخدمة العملاء أو هاتف أرضي.",
    labelEn: "Secondary phone",
    descriptionEn: "Optional second number (customer care or landline).",
    placeholder: "+20 2 0000 0000",
    isPublic: true,
  },
  {
    key: "contact.whatsapp",
    store: "company",
    type: "phone",
    tab: "contact",
    domain: "platform",
    label: "رقم واتساب",
    description:
      "بالرمز الدولي دون علامة + أو مسافات (مثال: 201016180477). اتركه فارغًا لإخفاء زر واتساب من الموقع.",
    labelEn: "WhatsApp number",
    descriptionEn: "International format without + or spaces (e.g. 201016180477). Leave empty to hide the WhatsApp button.",
    placeholder: "201016180477",
    isPublic: true,
  },
  {
    key: "contact.email",
    store: "company",
    type: "email",
    tab: "contact",
    domain: "platform",
    label: "البريد الإلكتروني",
    description: "البريد العام للتواصل، ويظهر في تذييل الموقع وعلى الفواتير.",
    labelEn: "Email",
    descriptionEn: "Public contact email, shown in the footer and on invoices.",
    placeholder: "info@montralift.com",
    isPublic: true,
  },
  {
    key: "contact.supportEmail",
    store: "company",
    type: "email",
    tab: "contact",
    domain: "platform",
    label: "بريد الدعم والشكاوى",
    description: "اختياري: يُستخدم إذا كان مختلفًا عن البريد العام.",
    labelEn: "Support email",
    descriptionEn: "Optional, when different from the public email.",
    placeholder: "support@montralift.com",
    isPublic: true,
  },
  {
    key: "contact.address",
    store: "company",
    type: "textarea",
    tab: "contact",
    domain: "platform",
    label: "العنوان (بالعربية)",
    description: "عنوان الشركة كما يظهر للزوار بالعربية وعلى الفواتير.",
    labelEn: "Address (Arabic)",
    descriptionEn: "Company address shown to Arabic visitors and on invoices.",
    placeholder: "القاهرة، جمهورية مصر العربية",
    isPublic: true,
  },
  {
    key: "contact.addressEn",
    store: "company",
    type: "textarea",
    tab: "contact",
    domain: "platform",
    label: "العنوان (بالإنجليزية)",
    description: "يظهر للزوار الذين يتصفحون الموقع بالإنجليزية.",
    labelEn: "Address (English)",
    descriptionEn: "Shown to visitors browsing in English.",
    placeholder: "Cairo, Egypt",
    isPublic: true,
  },
  {
    key: "contact.businessHours",
    store: "company",
    type: "text",
    tab: "contact",
    domain: "platform",
    label: "مواعيد العمل",
    description: "نص حر يظهر في صفحة التواصل وتذييل الموقع.",
    labelEn: "Business hours",
    descriptionEn: "Free text shown on the contact page and in the footer.",
    placeholder: "السبت - الخميس، 9 ص إلى 6 م",
    isPublic: true,
  },
  {
    key: "contact.mapsUrl",
    store: "company",
    type: "url",
    tab: "contact",
    domain: "platform",
    label: "رابط الموقع على خرائط جوجل",
    description: "عند تعبئته يصبح العنوان في تذييل الموقع رابطًا إلى الخريطة.",
    labelEn: "Google Maps link",
    descriptionEn: "When set, the footer address links to the map.",
    placeholder: "https://maps.app.goo.gl/...",
    isPublic: true,
  },
  {
    key: "contact.latitude",
    store: "company",
    type: "number",
    tab: "contact",
    domain: "platform",
    label: "خط العرض (Latitude)",
    description: "لبيانات السيو المنظمة (LocalBusiness).",
    labelEn: "Latitude",
    descriptionEn: "For structured SEO data (LocalBusiness).",
    placeholder: "30.0444",
    isPublic: true,
    min: -90,
    max: 90,
  },
  {
    key: "contact.longitude",
    store: "company",
    type: "number",
    tab: "contact",
    domain: "platform",
    label: "خط الطول (Longitude)",
    description: "لبيانات السيو المنظمة (LocalBusiness).",
    labelEn: "Longitude",
    descriptionEn: "For structured SEO data (LocalBusiness).",
    placeholder: "31.2357",
    isPublic: true,
    min: -180,
    max: 180,
  },
  {
    key: "social.facebook",
    store: "company",
    type: "url",
    tab: "contact",
    domain: "platform",
    label: "فيسبوك",
    description: "رابط صفحة مونترا على فيسبوك. اتركه فارغًا لإخفاء الأيقونة.",
    labelEn: "Facebook",
    descriptionEn: "Montra's Facebook page. Leave empty to hide the icon.",
    placeholder: "https://facebook.com/montralift",
    isPublic: true,
  },
  {
    key: "social.tiktok",
    store: "company",
    type: "url",
    tab: "contact",
    domain: "platform",
    label: "تيك توك",
    description: "رابط حساب مونترا على تيك توك. اتركه فارغًا لإخفاء الأيقونة.",
    labelEn: "TikTok",
    descriptionEn: "Montra's TikTok account. Leave empty to hide the icon.",
    placeholder: "https://tiktok.com/@montralift",
    isPublic: true,
  },
  {
    key: "social.instagram",
    store: "company",
    type: "url",
    tab: "contact",
    domain: "platform",
    label: "إنستغرام",
    description: "رابط حساب مونترا على إنستغرام. اتركه فارغًا لإخفاء الأيقونة.",
    labelEn: "Instagram",
    descriptionEn: "Montra's Instagram account. Leave empty to hide the icon.",
    placeholder: "https://instagram.com/montralift",
    isPublic: true,
  },
  {
    key: "social.youtube",
    store: "company",
    type: "url",
    tab: "contact",
    domain: "platform",
    label: "يوتيوب",
    description: "رابط قناة مونترا على يوتيوب. اتركه فارغًا لإخفاء الأيقونة.",
    labelEn: "YouTube",
    descriptionEn: "Montra's YouTube channel. Leave empty to hide the icon.",
    placeholder: "https://youtube.com/@montralift",
    isPublic: true,
  },
  {
    key: "social.linkedin",
    store: "company",
    type: "url",
    tab: "contact",
    domain: "platform",
    label: "لينكد إن",
    description: "رابط صفحة مونترا على لينكد إن. اتركه فارغًا لإخفاء الأيقونة.",
    labelEn: "LinkedIn",
    descriptionEn: "Montra's LinkedIn page. Leave empty to hide the icon.",
    placeholder: "https://linkedin.com/company/montralift",
    isPublic: true,
  },
  {
    key: "social.x",
    store: "company",
    type: "url",
    tab: "contact",
    domain: "platform",
    label: "إكس (تويتر)",
    description: "رابط حساب مونترا على إكس. اتركه فارغًا لإخفاء الأيقونة.",
    labelEn: "X (Twitter)",
    descriptionEn: "Montra's X account. Leave empty to hide the icon.",
    placeholder: "https://x.com/montralift",
    isPublic: true,
  },

  // ---------------------------------------------------------------- company
  {
    key: "company.name",
    store: "company",
    type: "text",
    tab: "company",
    domain: "platform",
    label: "اسم الشركة",
    description: "يظهر على الفواتير وأذون التسليم.",
    labelEn: "Company name",
    descriptionEn: "Shown on invoices and delivery notes.",
    placeholder: "Montra",
    isPublic: true,
  },
  {
    key: "company.tagline",
    store: "company",
    type: "text",
    tab: "company",
    domain: "platform",
    label: "الوصف المختصر",
    description: "سطر تعريفي قصير يظهر تحت اسم الشركة.",
    labelEn: "Tagline",
    descriptionEn: "Short line shown under the company name.",
    placeholder: "سوق قطع غيار وتجهيزات المصاعد",
    isPublic: true,
  },
  {
    key: "company.logo",
    store: "company",
    type: "image",
    tab: "company",
    domain: "platform",
    label: "شعار الشركة",
    description: "يظهر في رأس الفواتير وأذون التسليم.",
    labelEn: "Company logo",
    descriptionEn: "Shown in the header of invoices and delivery notes.",
    isPublic: true,
  },
  {
    key: "company.website",
    store: "company",
    type: "url",
    tab: "company",
    domain: "platform",
    label: "الموقع الإلكتروني",
    description: "عنوان الموقع كما يُطبع على المستندات.",
    labelEn: "Website",
    descriptionEn: "Site address as printed on documents.",
    placeholder: "montralift.com",
    isPublic: true,
  },
  {
    key: "site.title",
    store: "company",
    type: "text",
    tab: "company",
    domain: "platform",
    label: "عنوان الموقع",
    description: "يظهر في تبويب المتصفح وفي نتائج البحث.",
    labelEn: "Site title",
    descriptionEn: "Shown in the browser tab and in search results.",
    isPublic: true,
  },
  {
    key: "site.description",
    store: "company",
    type: "textarea",
    tab: "company",
    domain: "platform",
    label: "وصف الموقع",
    description: "الوصف الذي يظهر تحت عنوان الموقع في نتائج البحث.",
    labelEn: "Site description",
    descriptionEn: "The description shown under the site title in search results.",
    isPublic: true,
  },
  {
    key: "company.commercialRegistry",
    store: "company",
    type: "text",
    tab: "company",
    domain: "platform",
    label: "رقم السجل التجاري",
    description: "يظهر في الصفحات القانونية فقط؛ الفواتير مصممة دون بيانات ضريبية.",
    labelEn: "Commercial registry number",
    descriptionEn: "Shown on legal pages only; invoices carry no tax data.",
    isPublic: false,
  },
  {
    key: "company.taxId",
    store: "company",
    type: "text",
    tab: "company",
    domain: "platform",
    label: "الرقم الضريبي",
    description: "يظهر في الصفحات القانونية فقط؛ الفواتير مصممة دون بيانات ضريبية.",
    labelEn: "Tax ID",
    descriptionEn: "Shown on legal pages only; invoices carry no tax data.",
    isPublic: false,
  },
  {
    key: "moderation.reportsPerDay",
    store: "system",
    type: "number",
    domain: "platform",
    label: "حد البلاغات اليومية لكل مستخدم",
    description: "أقصى عدد من البلاغات يرسلها المستخدم يوميًا عن الطلبات والعروض والإعلانات ومقدمي الخدمات، لمنع إساءة استخدام البلاغات.",
    labelEn: "Reports per user per day",
    descriptionEn: "Maximum reports a user may file per day (requests, offers, listings, providers), to prevent report abuse.",
    defaultValue: "20",
    min: 1,
    max: 1000,
  },

  // ================================================================ services
  {
    key: "services.feeNewInstallation",
    store: "system",
    type: "number",
    tab: "services",
    domain: "services",
    label: "سعر معاينة التركيب الجديد (ج.م)",
    description: "يدفعه العميل لتأكيد حجز معاينة لتركيب مصعد جديد، ويُخصم من قيمة التنفيذ إذا أكمل.",
    labelEn: "New installation inspection fee (EGP)",
    descriptionEn: "Paid by the customer to confirm a new-installation inspection; deducted from the job if it goes ahead.",
    isPublic: true,
    defaultValue: "1500",
    min: 0,
    max: 1000000,
  },
  {
    key: "services.feeRepair",
    store: "system",
    type: "number",
    tab: "services",
    domain: "services",
    label: "سعر معاينة إصلاح عطل (ج.م)",
    description: "يدفعه العميل لتأكيد حجز معاينة لإصلاح عطل.",
    labelEn: "Repair inspection fee (EGP)",
    descriptionEn: "Paid by the customer to confirm a repair inspection.",
    isPublic: true,
    defaultValue: "500",
    min: 0,
    max: 1000000,
  },
  {
    key: "services.feeMaintenanceContract",
    store: "system",
    type: "number",
    tab: "services",
    domain: "services",
    label: "سعر معاينة عقد الصيانة الدورية (ج.م)",
    description: "يدفعه العميل لتأكيد حجز معاينة قبل عقد صيانة دورية.",
    labelEn: "Maintenance contract inspection fee (EGP)",
    descriptionEn: "Paid by the customer to confirm an inspection before a maintenance contract.",
    isPublic: true,
    defaultValue: "750",
    min: 0,
    max: 1000000,
  },
  {
    key: "services.feeModernization",
    store: "system",
    type: "number",
    tab: "services",
    domain: "services",
    label: "سعر معاينة التحديث والتجديد (ج.م)",
    description: "يدفعه العميل لتأكيد حجز معاينة لتحديث مصعد قائم.",
    labelEn: "Modernization inspection fee (EGP)",
    descriptionEn: "Paid by the customer to confirm a modernization inspection.",
    isPublic: true,
    defaultValue: "1000",
    min: 0,
    max: 1000000,
  },
  {
    key: "services.depositPercent",
    store: "system",
    type: "number",
    tab: "services",
    domain: "services",
    label: "نسبة مقدم التنفيذ (%)",
    description: "النسبة الافتراضية من صافي عرض السعر التي يدفعها العميل لبدء التنفيذ، ويمكن تغييرها في كل عرض.",
    labelEn: "Execution deposit (%)",
    descriptionEn: "Default share of the net quote the customer pays to start the work; adjustable per quote.",
    isPublic: true,
    defaultValue: "30",
    min: 0,
    max: 100,
  },
  {
    key: "services.emergencyPhone",
    store: "system",
    type: "phone",
    tab: "services",
    domain: "services",
    label: "رقم طوارئ الصيانة",
    description: "إذا تُرك فارغًا يستخدم الموقع هاتف المبيعات.",
    labelEn: "Maintenance emergency phone",
    descriptionEn: "When empty, the site uses the sales phone.",
    placeholder: "+20 100 000 0000",
    isPublic: true,
  },
  {
    key: "services.jobsPerDay",
    store: "system",
    type: "number",
    domain: "services",
    label: "حد طلبات الخدمة اليومية للعميل",
    description: "أقصى عدد من طلبات الخدمة الجديدة ينشرها العميل يوميًا.",
    labelEn: "Service jobs per customer per day",
    descriptionEn: "Maximum new service jobs a customer may post per day.",
    defaultValue: "5",
    min: 1,
    max: 1000,
    envFallback: "SERVICE_JOBS_PER_DAY",
  },
  {
    key: "services.jobsPerDayPro",
    store: "system",
    type: "number",
    domain: "services",
    label: "حد طلبات الخدمة اليومية للفني أو الشركة الموثّقة",
    description: "أقصى عدد من طلبات الخدمة الجديدة ينشرها الفني أو الشركة الموثّقة يوميًا.",
    labelEn: "Service jobs per verified pro per day",
    descriptionEn: "Maximum new service jobs a verified technician or company may post per day.",
    defaultValue: "15",
    min: 1,
    max: 1000,
    envFallback: "SERVICE_JOBS_PER_DAY_PRO",
  },
  {
    key: "services.offersPerDay",
    store: "system",
    type: "number",
    domain: "services",
    label: "حد العروض اليومية لمقدم الخدمة",
    description: "أقصى عدد من العروض الجديدة يرسلها مقدم الخدمة يوميًا على طلبات الخدمة.",
    labelEn: "Offers per provider per day",
    descriptionEn: "Maximum new offers a provider may send on service jobs per day.",
    defaultValue: "60",
    min: 1,
    max: 10000,
    envFallback: "SERVICE_OFFERS_PER_DAY",
  },
  {
    key: "services.contractProposalsPerDay",
    store: "system",
    type: "number",
    domain: "services",
    label: "حد عروض عقود الصيانة اليومية",
    description: "أقصى عدد من عروض عقود الصيانة الجديدة يرسلها مقدم الخدمة يوميًا.",
    labelEn: "Maintenance contract proposals per day",
    descriptionEn: "Maximum new maintenance-contract proposals a provider may send per day.",
    defaultValue: "20",
    min: 1,
    max: 1000,
  },
  {
    key: "services.profileContactsPerDay",
    store: "system",
    type: "number",
    domain: "services",
    label: "حد كشف أرقام مقدمي الخدمة يوميًا",
    description: "أقصى عدد من مقدمي الخدمة يكشف العميل أرقامهم يوميًا من الدليل؛ يحمي الأرقام من الجمع الآلي.",
    labelEn: "Provider contact reveals per day",
    descriptionEn: "Maximum provider contacts a customer may reveal from the directory per day; protects numbers from scraping.",
    defaultValue: "20",
    min: 1,
    max: 1000,
  },
  {
    key: "providers.phase",
    store: "system",
    type: "select",
    domain: "services",
    label: "مرحلة الربح من مقدمي الخدمة",
    description: "مفتوحة: مجانية للجميع. اشتراك: حصة شهرية مجانية ثم اشتراك.",
    labelEn: "Provider monetization phase",
    descriptionEn: "OPEN: free for all. SUBSCRIPTION: monthly free quota, then a subscription.",
    defaultValue: "OPEN",
    options: [
      { value: "OPEN", labelAr: "مفتوحة (مجانًا)", labelEn: "Open (free)" },
      { value: "SUBSCRIPTION", labelAr: "اشتراك", labelEn: "Subscription" },
    ],
    profitSwitch: true,
    profitOffValue: "OPEN",
  },
  {
    key: "providers.freeJobsPerMonth",
    store: "system",
    type: "number",
    domain: "services",
    label: "الطلبات المجانية شهريًا لمقدم الخدمة",
    description: "عدد طلبات الخدمة التي يرد عليها مقدم الخدمة غير المشترك شهريًا عندما تكون المرحلة «اشتراك».",
    labelEn: "Free jobs per provider per month",
    descriptionEn: "Jobs a non-subscribed provider may answer per month when the phase is SUBSCRIPTION.",
    defaultValue: "5",
    min: 0,
    max: 10000,
  },
  {
    key: "providers.subscriptionPrices",
    store: "system",
    type: "json",
    domain: "services",
    label: "سعر اشتراك مقدم الخدمة الشهري حسب الدولة",
    description: "بعملة كل دولة، مثل {\"EG\":300}. يُعدَّل من صفحة إعدادات الخدمات.",
    labelEn: "Monthly provider subscription price per country",
    descriptionEn: "In each country's currency, e.g. {\"EG\":300}. Edited on the services settings page.",
    defaultValue: "{}",
    adminHref: "/dashboard/providers/settings",
  },
  {
    key: "providers.jobTtlDays",
    store: "system",
    type: "number",
    domain: "services",
    label: "مدة بقاء طلب الخدمة مفتوحًا (أيام)",
    description: "يبقى طلب الخدمة مفتوحًا لتلقي العروض طوال هذه المدة.",
    labelEn: "Service job lifetime (days)",
    descriptionEn: "Days a service job stays open for offers.",
    defaultValue: "7",
    min: 1,
    max: 60,
  },
  {
    key: "providers.contractBilling",
    store: "system",
    type: "boolean",
    domain: "services",
    label: "تحصيل عقود الصيانة عبر مونترا",
    description: "عند التفعيل تُحصِّل مونترا القيمة الشهرية للعقد وتحتفظ بعمولتها. عند الإيقاف يبقى الدفع خارج المنصة ويُسجَّل السعر المتفق عليه فقط.",
    labelEn: "Bill maintenance contracts in-app",
    descriptionEn: "When on, Montra collects the monthly contract price and keeps its commission. When off, money stays off-platform and only the agreed price is recorded.",
    defaultValue: "0",
    profitSwitch: true,
  },
  {
    key: "providers.contractCommissionPercent",
    store: "system",
    type: "number",
    domain: "services",
    label: "عمولة مونترا على عقود الصيانة المحصّلة (%)",
    description: "تُطبَّق فقط عند تفعيل تحصيل العقود عبر مونترا.",
    labelEn: "Montra commission on in-app contracts (%)",
    descriptionEn: "Applies only when in-app contract billing is on.",
    defaultValue: "5",
    min: 0,
    max: 100,
  },

  // =================================================================== store
  // ------------------------------------------- verified pro discount (store)
  // Read by PricingEngineService (pricing-engine/pro-discount.ts). Private.
  {
    key: "pro.discountEnabled",
    store: "system",
    type: "boolean",
    tab: "pro",
    domain: "store",
    label: "تفعيل خصم الفنيين والشركات",
    description:
      "عند التفعيل يرى الفني أو الشركة الموثّقة سعرًا أقل على منتجات المتجر بعد تسجيل الدخول، ويُحتسب الخصم نفسه عند إتمام الطلب.",
    labelEn: "Enable pro discount",
    descriptionEn: "When on, verified technicians and companies see a lower store price after signing in, and checkout applies the same discount.",
    defaultValue: "0",
  },
  {
    key: "pro.technicianCommissionWaiverPct",
    store: "system",
    type: "number",
    tab: "pro",
    domain: "store",
    label: "نسبة التنازل عن العمولة للفنيين (%)",
    description:
      "النسبة من عمولة مونترا على المنتج التي تُخصم من سعر الفني الموثّق. 0 = بلا خصم، 100 = التنازل عن العمولة كاملة (مع بقاء الحد الأدنى للهامش).",
    labelEn: "Commission waived for technicians (%)",
    descriptionEn: "Share of Montra's item commission taken off a verified technician's price. 0 = none, 100 = the whole commission (minimum margin still applies).",
    placeholder: "0",
    defaultValue: "0",
    min: 0,
    max: 100,
  },
  {
    key: "pro.companyCommissionWaiverPct",
    store: "system",
    type: "number",
    tab: "pro",
    domain: "store",
    label: "نسبة التنازل عن العمولة للشركات (%)",
    description: "مثل نسبة الفنيين، لكنها تخص الشركات الموثّقة.",
    labelEn: "Commission waived for companies (%)",
    descriptionEn: "Like the technician share, for verified companies.",
    placeholder: "0",
    defaultValue: "0",
    min: 0,
    max: 100,
  },
  {
    key: "pro.minMarginPct",
    store: "system",
    type: "number",
    tab: "pro",
    domain: "store",
    label: "الحد الأدنى لهامش مونترا بعد الخصم (% من سعر المورّد)",
    description:
      "لا ينزل سعر الفني أو الشركة عن سعر المورّد مضافًا إليه هذه النسبة، ولا عن الحد الأدنى العام للهامش في إعدادات التسعير أيهما أعلى. وتنطبق أيضًا بعد إضافة خصم نقاط الولاء.",
    labelEn: "Minimum Montra margin after discount (% of supplier price)",
    descriptionEn: "A pro price never drops below the supplier price plus this share, nor below the global minimum margin, whichever is higher; also applies after loyalty discounts.",
    placeholder: "0",
    defaultValue: "0",
    min: 0,
    max: 100,
  },
  {
    key: "pro.maxCombinedDiscountPct",
    store: "system",
    type: "number",
    tab: "pro",
    domain: "store",
    label: "الحد الأقصى لمجموع خصم الفني ونقاط الولاء (%)",
    description:
      "يجتمع خصم الفني أو الشركة مع خصم نقاط الولاء، بشرط ألا يتجاوز مجموعهما هذه النسبة من السعر العادي للمنتجات. يُخفَّض خصم النقاط وحده عند التجاوز. 0 = بلا حد إضافي.",
    labelEn: "Max combined pro + loyalty discount (%)",
    descriptionEn: "Pro and loyalty discounts combine up to this share of the regular items total; only the loyalty part is reduced when exceeded. 0 = no extra cap.",
    placeholder: "0",
    defaultValue: "0",
    min: 0,
    max: 100,
  },

  // ------------------------------------------------ store pricing (pricing-engine)
  {
    key: "commission_bands",
    store: "system",
    type: "json",
    domain: "store",
    label: "شرائح العمولة التنازلية",
    description: "شرائح هامشية تُطبَّق على سعر المورّد لكل صنف. تُعدَّل من تبويب العمولات والتسعير.",
    labelEn: "Degressive commission bands",
    descriptionEn: "Marginal brackets applied to each item's supplier price. Edited on the pricing tab.",
    defaultValue: "",
    adminHref: "/dashboard/settings?tab=pricing",
  },
  {
    key: "commission_rate",
    store: "system",
    type: "number",
    domain: "store",
    label: "نسبة العمولة الثابتة (احتياطية)",
    description: "نسبة عمولة المنصة على سعر المورّد عندما تكون شرائح العمولة فارغة أو غير صالحة (0.03 تعني 3%).",
    labelEn: "Flat commission rate (fallback)",
    descriptionEn: "Platform commission on the supplier price when the bands are empty or invalid (0.03 = 3%).",
    defaultValue: "0.03",
    ...FRACTION,
  },
  {
    key: "commission_max_cap_egp",
    store: "system",
    type: "number",
    domain: "store",
    label: "الحد الأقصى للعمولة الثابتة (ج.م)",
    description: "سقف العمولة لكل وحدة مع النسبة الثابتة الاحتياطية.",
    labelEn: "Flat commission cap (EGP)",
    descriptionEn: "Per-unit commission cap used with the fallback flat rate.",
    defaultValue: "1000",
    min: 0,
    max: 10000000,
  },
  {
    key: "minimum_margin_rate",
    store: "system",
    type: "number",
    domain: "store",
    label: "الحد الأدنى لهامش الربح",
    description: "يضمن أن يزيد سعر البيع على سعر المورّد بهذه النسبة على الأقل (0.01 تعني 1%).",
    labelEn: "Minimum margin rate",
    descriptionEn: "Guarantees the sale price exceeds the supplier price by at least this fraction (0.01 = 1%).",
    defaultValue: "0.01",
    ...FRACTION,
  },
  // --------------------------------------------------------------- loyalty
  {
    key: "loyalty_enabled",
    store: "system",
    type: "number",
    domain: "store",
    label: "تفعيل برنامج الولاء",
    description: "1 لتفعيل الخصومات المتدرجة للعملاء، و0 لإيقاف البرنامج.",
    labelEn: "Loyalty program enabled",
    descriptionEn: "1 turns on tiered customer discounts, 0 turns the program off.",
    defaultValue: "1",
    min: 0,
    max: 1,
  },
  {
    key: "loyalty_window_days",
    store: "system",
    type: "number",
    domain: "store",
    label: "فترة الولاء (أيام)",
    description: "الفترة المتحركة لقيمة الطلبات المسلَّمة التي تحدد مستوى العميل.",
    labelEn: "Loyalty window (days)",
    descriptionEn: "Rolling window of delivered order value that sets the customer's tier.",
    defaultValue: "90",
    min: 1,
    max: 3650,
  },
  {
    key: "loyalty_silver_threshold_egp",
    store: "system",
    type: "number",
    domain: "store",
    label: "حد المستوى الفضي (ج.م)",
    description: "قيمة الطلبات المسلَّمة خلال الفترة المطلوبة للوصول إلى المستوى الفضي.",
    labelEn: "Silver threshold (EGP)",
    descriptionEn: "Delivered value within the window needed for the silver tier.",
    defaultValue: "50000",
    min: 0,
    max: 1000000000,
  },
  {
    key: "loyalty_gold_threshold_egp",
    store: "system",
    type: "number",
    domain: "store",
    label: "حد المستوى الذهبي (ج.م)",
    description: "قيمة الطلبات المسلَّمة خلال الفترة المطلوبة للوصول إلى المستوى الذهبي.",
    labelEn: "Gold threshold (EGP)",
    descriptionEn: "Delivered value within the window needed for the gold tier.",
    defaultValue: "150000",
    min: 0,
    max: 1000000000,
  },
  {
    key: "loyalty_silver_discount",
    store: "system",
    type: "number",
    domain: "store",
    label: "نسبة خصم المستوى الفضي",
    description: "خصم طلبات العملاء الفضيين (0.01 تعني 1%).",
    labelEn: "Silver discount",
    descriptionEn: "Discount for silver customers (0.01 = 1%).",
    defaultValue: "0.01",
    ...FRACTION,
  },
  {
    key: "loyalty_gold_discount",
    store: "system",
    type: "number",
    domain: "store",
    label: "نسبة خصم المستوى الذهبي",
    description: "خصم طلبات العملاء الذهبيين (0.02 تعني 2%).",
    labelEn: "Gold discount",
    descriptionEn: "Discount for gold customers (0.02 = 2%).",
    defaultValue: "0.02",
    ...FRACTION,
  },
  {
    key: "loyalty_margin_guard",
    store: "system",
    type: "number",
    domain: "store",
    label: "نسبة حماية الهامش",
    description: "لا يتجاوز خصم الولاء هذه النسبة من هامش المنصة في الطلب (0.5 تعني 50%).",
    labelEn: "Margin guard",
    descriptionEn: "Loyalty discount never exceeds this fraction of the order's platform margin (0.5 = 50%).",
    defaultValue: "0.5",
    ...FRACTION,
  },
  {
    key: "loyalty_monthly_cap_egp",
    store: "system",
    type: "number",
    domain: "store",
    label: "السقف الشهري لخصومات الولاء (ج.م)",
    description: "أقصى إجمالي خصم لكل عميل في الشهر. 0 يلغي السقف.",
    labelEn: "Monthly loyalty cap (EGP)",
    descriptionEn: "Maximum total discount per customer per month. 0 = no cap.",
    defaultValue: "5000",
    min: 0,
    max: 100000000,
  },
  // -------------------------------------------------------------- shipping
  {
    key: "shipping_base_cost",
    store: "system",
    type: "number",
    domain: "store",
    label: "تكلفة الشحن الأساسية (ج.م)",
    description: "التكلفة الأساسية في حساب الشحن القديم حسب المسافة والوزن والحجم.",
    labelEn: "Base shipping cost (EGP)",
    descriptionEn: "Base cost in the legacy distance/weight/volume shipping formula.",
    defaultValue: "20",
    min: 0,
    max: 1000000,
  },
  {
    key: "shipping_per_km_rate",
    store: "system",
    type: "number",
    domain: "store",
    label: "تكلفة الشحن لكل كيلومتر (ج.م)",
    description: "تكلفة كل كيلومتر في حساب الشحن حسب المسافة.",
    labelEn: "Shipping per km (EGP)",
    descriptionEn: "Cost per kilometre in the distance-based formula.",
    defaultValue: "0.5",
    min: 0,
    max: 100000,
  },
  {
    key: "shipping_per_volume_rate",
    store: "system",
    type: "number",
    domain: "store",
    label: "تكلفة الشحن لكل سم³ (ج.م)",
    description: "تكلفة كل سنتيمتر مكعب في حساب الشحن حسب الحجم.",
    labelEn: "Shipping per cm³ (EGP)",
    descriptionEn: "Cost per cubic centimetre in the volume-based formula.",
    defaultValue: "0.01",
    min: 0,
    max: 100000,
  },
  {
    key: "shipping_per_weight_rate",
    store: "system",
    type: "number",
    domain: "store",
    label: "تكلفة الشحن لكل كجم (ج.م)",
    description: "تكلفة كل كيلوجرام في حساب الشحن حسب الوزن.",
    labelEn: "Shipping per kg (EGP)",
    descriptionEn: "Cost per kilogram in the weight-based formula.",
    defaultValue: "5",
    min: 0,
    max: 100000,
  },
  {
    key: "shipping_max_cost",
    store: "system",
    type: "number",
    domain: "store",
    label: "الحد الأقصى لتكلفة الشحن (ج.م)",
    description: "سقف تكلفة الشحن في الحساب القديم لمنع الرسوم المفرطة.",
    labelEn: "Shipping cost cap (EGP)",
    descriptionEn: "Cap on the legacy shipping cost to prevent excessive fees.",
    defaultValue: "500",
    min: 0,
    max: 10000000,
  },
  {
    key: "shipping_class_rates",
    store: "system",
    type: "json",
    domain: "store",
    label: "أسعار فئات الشحن",
    description: "أسعار الشحن حسب فئة الصنف والمحافظة. تُعدَّل من تبويب الشحن.",
    labelEn: "Shipping class rates",
    descriptionEn: "Shipping prices by item class and governorate. Edited on the shipping tab.",
    defaultValue: "",
    adminHref: "/dashboard/settings?tab=shipping",
  },
  {
    key: "shipping_estimate_warn_pct",
    store: "system",
    type: "number",
    domain: "store",
    label: "حد التنبيه لفرق تقدير الشحن (%)",
    description: "يُنبَّه المسؤول عندما يختلف الشحن الفعلي عن التقدير بأكثر من هذه النسبة.",
    labelEn: "Shipping estimate warning threshold (%)",
    descriptionEn: "Admins are warned when the actual shipping cost differs from the estimate by more than this share.",
    defaultValue: "25",
    min: 0,
    max: 1000,
  },
  // ------------------------------------------------------ trader assignment
  // ONE supplier selection (docs/SUPPLIER_SELECTION.md): priced supplier
  // first, then the next cheapest eligible supplier. Its only knobs are the
  // mode below, listing_stale_days and reliability_min_score (+ the credit
  // limit). The weight/strategy keys of the retired algorithms
  // (assignment_strategy, assignment_*_weight, availability_*_weight,
  // assignment_prefer_priced_supplier) are no longer registered (phase 2B).
  {
    key: "order_assignment_mode",
    store: "system",
    type: "select",
    domain: "store",
    label: "طريقة إسناد الطلبات",
    description: "تلقائي: يُسنَد الطلب الفرعي مباشرة إلى المورّد صاحب السعر المعروض، ثم إلى أرخص مورّد مؤهَّل متاح. يدوي: يقترح النظام المورّد وينتظر الطلب إسناد المسؤول.",
    labelEn: "Order assignment mode",
    descriptionEn: "automatic: a sub-order goes straight to the priced supplier, else the next cheapest eligible supplier. manual: the system recommends a supplier and the sub-order waits for an admin.",
    defaultValue: "automatic",
    options: [
      { value: "automatic", labelAr: "تلقائي", labelEn: "Automatic" },
      { value: "manual", labelAr: "يدوي", labelEn: "Manual" },
    ],
  },
  {
    key: "listing_stale_days",
    store: "system",
    type: "number",
    domain: "store",
    label: "مدة تقادم العروض (أيام)",
    description: "العروض التي لم تُحدَّث خلال هذه المدة تفقد جزءًا من درجة الإسناد. 0 يلغي العقوبة.",
    labelEn: "Listing staleness (days)",
    descriptionEn: "Listings not updated within this period lose assignment score. 0 disables the penalty.",
    defaultValue: "30",
    min: 0,
    max: 3650,
  },
  {
    key: "reliability_min_score",
    store: "system",
    type: "number",
    domain: "store",
    label: "الحد الأدنى لموثوقية التاجر",
    description: "يُستبعد التجار الأقل من هذه الدرجة (0–100) من الإسناد التلقائي.",
    labelEn: "Minimum trader reliability",
    descriptionEn: "Traders below this score (0–100) are excluded from automatic assignment.",
    defaultValue: "30",
    min: 0,
    max: 100,
  },
  // --------------------------------------------------------------- returns
  {
    key: "return_window_days",
    store: "system",
    type: "number",
    domain: "store",
    label: "فترة الإرجاع (أيام)",
    description: "عدد الأيام بعد تأكيد التسليم المتاحة للعميل لطلب إرجاع.",
    labelEn: "Return window (days)",
    descriptionEn: "Days after delivery confirmation during which a customer may request a return.",
    defaultValue: "14",
    min: 0,
    max: 365,
  },
  {
    key: "returns.escalationDays",
    store: "system",
    type: "number",
    domain: "store",
    label: "تصعيد طلبات الإرجاع المعلقة (أيام)",
    description: "يُصعَّد طلب الإرجاع إلى الإدارة إذا بقي دون رد من التاجر هذه المدة.",
    labelEn: "Escalate pending returns after (days)",
    descriptionEn: "A return request still unanswered by the trader after this many days is escalated to admins.",
    defaultValue: "3",
    min: 1,
    max: 60,
  },
  // ---------------------------------------------------------- price guard
  {
    key: "listings.priceReviewDeviationPct",
    store: "system",
    type: "number",
    domain: "store",
    label: "انحراف السعر الذي يوجب المراجعة (%)",
    description: "يُحال عرض التاجر إلى المراجعة إذا ابتعد سعره عن متوسط السوق بأكثر من هذه النسبة.",
    labelEn: "Price deviation requiring review (%)",
    descriptionEn: "A trader listing goes to review when its price deviates from the market average by more than this share.",
    defaultValue: "50",
    min: 0,
    max: 1000,
  },
  {
    key: "listings.priceWarnDeviationPct",
    store: "system",
    type: "number",
    domain: "store",
    label: "انحراف السعر الذي يظهر معه تنبيه (%)",
    description: "يظهر للتاجر تنبيه إذا ابتعد سعره عن متوسط السوق بأكثر من هذه النسبة.",
    labelEn: "Price deviation warning (%)",
    descriptionEn: "The trader sees a warning when the price deviates from the market average by more than this share.",
    defaultValue: "25",
    min: 0,
    max: 1000,
  },
  {
    key: "listings.ownPriceReviewChangePct",
    store: "system",
    type: "number",
    domain: "store",
    label: "تغيير التاجر لسعره الذي يوجب المراجعة (%)",
    description: "يُحال العرض إلى المراجعة إذا غيّر التاجر سعره بأكثر من هذه النسبة دفعة واحدة.",
    labelEn: "Own price change requiring review (%)",
    descriptionEn: "A listing goes to review when the trader changes its price by more than this share at once.",
    defaultValue: "60",
    min: 0,
    max: 1000,
  },

  // ================================================================= markets
  {
    key: "market.phase",
    store: "system",
    type: "select",
    domain: "markets",
    label: "مرحلة الربح في السوق المفتوح",
    description: "مفتوحة: مجاني وبلا حدود للتجار. حصة: عدد عروض مجانية شهريًا ثم ترقية. اشتراك: الحصة نفسها مع تقديم عروض المشتركين في ترتيب العميل.",
    labelEn: "Open market monetization phase",
    descriptionEn: "OPEN: free and unlimited for traders. QUOTA: free offers per month, then an upsell. SUBSCRIPTION: same quota and subscribers ranked first.",
    defaultValue: "OPEN",
    options: [
      { value: "OPEN", labelAr: "مفتوحة (مجانًا)", labelEn: "Open (free)" },
      { value: "QUOTA", labelAr: "حصة شهرية", labelEn: "Monthly quota" },
      { value: "SUBSCRIPTION", labelAr: "اشتراك", labelEn: "Subscription" },
    ],
    profitSwitch: true,
    profitOffValue: "OPEN",
  },
  {
    key: "market.freeOffersPerMonth",
    store: "system",
    type: "number",
    domain: "markets",
    label: "العروض المجانية شهريًا للتاجر",
    description: "عدد العروض الجديدة المجانية للتاجر غير المشترك شهريًا في مرحلتي «حصة» و«اشتراك».",
    labelEn: "Free offers per trader per month",
    descriptionEn: "New offers a non-subscribed trader may send per month in the QUOTA and SUBSCRIPTION phases.",
    defaultValue: "20",
    min: 0,
    max: 10000,
  },
  {
    key: "market.subscriptionPrices",
    store: "system",
    type: "json",
    domain: "markets",
    label: "سعر اشتراك التاجر الشهري حسب الدولة",
    description: "بعملة كل دولة، مثل {\"EG\":500}. يُعدَّل من صفحة إعدادات السوق.",
    labelEn: "Monthly trader subscription price per country",
    descriptionEn: "In each country's currency, e.g. {\"EG\":500}. Edited on the market settings page.",
    defaultValue: "{}",
    adminHref: "/dashboard/market-settings",
  },
  {
    key: "market.rescueHours",
    store: "system",
    type: "number",
    domain: "markets",
    label: "إنقاذ الطلب بلا عروض بعد (ساعات)",
    description: "عدد ساعات النشاط (08–22 بتوقيت دولة الطلب) دون عروض قبل بدء خطوات الإنقاذ.",
    labelEn: "Rescue a request without offers after (hours)",
    descriptionEn: "Awake hours (08–22 in the request country) without offers before the rescue steps start.",
    defaultValue: "6",
    min: 1,
    max: 72,
  },
  {
    key: "market.whatsappFallbackMinutes",
    store: "system",
    type: "number",
    domain: "markets",
    label: "واتساب للتاجر الذي لم يفتح الطلب بعد (دقائق)",
    description: "بعد كم دقيقة من الإشعار يصل الطلب للتاجر الذي لم يفتحه على واتساب.",
    labelEn: "WhatsApp fallback for an unopened request (minutes)",
    descriptionEn: "Minutes after the push before a trader who did not open the request gets it on WhatsApp.",
    defaultValue: "20",
    min: 1,
    max: 1440,
  },
  {
    key: "market.traderReminderHours",
    store: "system",
    type: "number",
    domain: "markets",
    label: "تذكير التاجر الذي فتح الطلب بلا رد (ساعات)",
    description: "تذكير واحد للتاجر الذي فتح الطلب ولم يرسل عرضًا ولم يعتذر.",
    labelEn: "Reminder for a trader who opened but did not answer (hours)",
    descriptionEn: "One reminder for a trader who opened the request but neither offered nor declined.",
    defaultValue: "3",
    min: 1,
    max: 72,
  },
  {
    key: "market.customerWhatsappBatchMinutes",
    store: "system",
    type: "number",
    domain: "markets",
    label: "أقل فاصل بين رسائل واتساب للعميل عن العروض (دقائق)",
    description: "العميل بلا تطبيق يسمع عن العروض الجديدة على واتساب مرة كل هذه المدة كحد أقصى.",
    labelEn: "Minimum gap between customer WhatsApp offer notices (minutes)",
    descriptionEn: "A customer without the app hears about new offers on WhatsApp at most this often.",
    defaultValue: "30",
    min: 5,
    max: 1440,
  },
  {
    key: "market.staleAlertHours",
    store: "system",
    type: "number",
    domain: "markets",
    label: "تنبيه الإدارة لطلب بلا عروض بعد (ساعات)",
    description: "لا يسبق ساعات الإنقاذ المضبوطة في «إنقاذ الطلب بلا عروض».",
    labelEn: "Admin alert for a request without offers after (hours)",
    descriptionEn: "Never earlier than the rescue hours setting.",
    defaultValue: "2",
    min: 1,
    max: 72,
  },
  {
    key: "market.requestTtlHours",
    store: "system",
    type: "number",
    domain: "markets",
    label: "مدة قبول الطلب للعروض (ساعات)",
    description: "المدة التي يبقى فيها الطلب مفتوحًا لاستقبال العروض قبل أن ينتهي.",
    labelEn: "How long a request accepts offers (hours)",
    descriptionEn: "How long a request stays open to offers before it expires.",
    defaultValue: "72",
    min: 6,
    max: 720,
  },
  {
    key: "market.reviewRequestDelayHours",
    store: "system",
    type: "number",
    domain: "markets",
    label: "طلب تقييم التاجر بعد كشف الرقم (ساعات)",
    description: "المدة بين كشف رقم التاجر وسؤال العميل أن يقيّمه.",
    labelEn: "Ask for a trader rating after the reveal (hours)",
    descriptionEn: "Time between the contact reveal and asking the customer to rate the trader.",
    defaultValue: "72",
    min: 1,
    max: 720,
  },
  {
    key: "market.traderDealAskHours",
    store: "system",
    type: "number",
    domain: "markets",
    label: "سؤال التاجر «هل تمت الصفقة؟» بعد كشف الرقم (ساعات)",
    description: "من هذه المدة يستطيع التاجر الإبلاغ عن نتيجة الصفقة ويُسأل عنها.",
    labelEn: "Ask the trader «was the deal made?» after the reveal (hours)",
    descriptionEn: "From then on the trader may report the deal outcome and is asked about it.",
    defaultValue: "48",
    min: 1,
    max: 720,
  },
  {
    key: "growth.attributionWindowDays",
    store: "system",
    type: "number",
    domain: "markets",
    label: "مدة حفظ مصدر الزائر (أيام)",
    description: "كم يوم يُنسب الطلب أو التسجيل إلى أول زيارة جاءت من إعلان أو QR أو دعوة. بعدها يُحسب «دخول مباشر».",
    labelEn: "How long a visitor's source is remembered (days)",
    descriptionEn: "How many days a request or signup is credited to the first visit that came from an ad, QR or invite. After that it counts as direct.",
    defaultValue: "30",
    min: 1,
    max: 365,
  },
  {
    key: "growth.metaCapiEnabled",
    store: "system",
    type: "boolean",
    domain: "markets",
    label: "إرسال حدث Lead إلى ميتا من السيرفر",
    description: "يعمل فقط إذا وُضع معرّف البكسل والتوكن في إعدادات السيرفر. أغلقه لإيقاف الإرسال دون حذف المفاتيح.",
    labelEn: "Send the Lead event to Meta from the server",
    descriptionEn: "Only works when the pixel id and token are set in the server environment. Turn it off to stop sending without removing the keys.",
    defaultValue: "1",
  },
  {
    key: "market.widenEnabled",
    store: "system",
    type: "boolean",
    domain: "markets",
    label: "توسيع الطلب تلقائيًا إن تأخرت العروض",
    description: "يُرسل الطلب لتجار إضافيين في نفس الدولة فقط (أقسام مجاورة ثم أي تاجر بالدولة) حين لا تكفي العروض.",
    labelEn: "Auto-widen requests without enough offers",
    descriptionEn: "Sends the request to more traders in the SAME country only (adjacent categories, then any trader in the country) when offers are too few.",
    defaultValue: "1",
  },
  {
    key: "market.widenAfterMinutes",
    store: "system",
    type: "number",
    domain: "markets",
    label: "التوسيع بعد (دقائق)",
    description: "بعد كم دقيقة من الإرسال (وبين كل خطوتين) يتوسع الطلب إن لم تصل عروض كافية.",
    labelEn: "Widen after (minutes)",
    descriptionEn: "Minutes after dispatch (and between steps) before widening, while offers are too few.",
    defaultValue: "60",
    min: 5,
    max: 1440,
  },
  {
    key: "market.widenMinOffers",
    store: "system",
    type: "number",
    domain: "markets",
    label: "أقل عدد عروض يوقف التوسيع",
    description: "إذا وصل الطلب لهذا العدد من العروض النشطة لا يتوسع.",
    labelEn: "Offers that stop widening",
    descriptionEn: "A request with at least this many active offers is not widened.",
    defaultValue: "2",
    min: 1,
    max: 20,
  },
  {
    key: "market.widenMaxExtraTraders",
    store: "system",
    type: "number",
    domain: "markets",
    label: "أقصى عدد تجار إضافيين في الخطوة",
    description: "الحد الأقصى للتجار الجدد الذين يُرسل لهم الطلب في كل خطوة توسيع.",
    labelEn: "Max extra traders per widening step",
    descriptionEn: "Upper bound of new traders a request reaches in each widening step.",
    defaultValue: "15",
    min: 1,
    max: 100,
  },
  {
    key: "market.widenMaxSteps",
    store: "system",
    type: "number",
    domain: "markets",
    label: "أقصى عدد خطوات التوسيع للطلب",
    description: "كم مرة يتوسع الطلب الواحد على الأكثر.",
    labelEn: "Max widening steps per request",
    descriptionEn: "How many times one request may be widened at most.",
    defaultValue: "2",
    min: 1,
    max: 5,
  },
  {
    key: "market.foundingMaxPerCountry",
    store: "system",
    type: "number",
    domain: "markets",
    label: "أقصى عدد للتجار المؤسسين في كل دولة",
    description: "لا يُفعَّل تاجر مؤسس جديد في دولة بلغت هذا الحد.",
    labelEn: "Max founding traders per country",
    descriptionEn: "A new founding trader cannot be set in a country that reached this limit.",
    defaultValue: "50",
    min: 1,
    max: 1000,
  },
  {
    key: "market.foundingFreeMonths",
    store: "system",
    type: "number",
    domain: "markets",
    label: "مدة اشتراك التاجر المؤسس المجاني (شهور)",
    description: "تُمنح عند تفعيل صفة المؤسس، ثم يعود التاجر إلى خطته العادية.",
    labelEn: "Founding trader free period (months)",
    descriptionEn: "Granted when the founding flag is set; afterwards the trader returns to the normal plan.",
    defaultValue: "12",
    min: 1,
    max: 60,
  },
  {
    key: "market.planExpiryNoticeDays",
    store: "system",
    type: "number",
    domain: "markets",
    label: "إشعار قرب انتهاء الاشتراك قبل (أيام)",
    description: "يصل التاجر إشعار مرة واحدة قبل انتهاء اشتراكه بهذه المدة.",
    labelEn: "Plan-ends-soon notice (days before)",
    descriptionEn: "The trader gets one notice this many days before the subscription ends.",
    defaultValue: "30",
    min: 1,
    max: 90,
  },
  {
    key: "market.priorityEnabled",
    store: "system",
    type: "boolean",
    domain: "markets",
    label: "أولوية التجار المؤسسين في الطلبات الجديدة",
    description: "يصل الطلب الجديد للتجار المؤسسين أولًا، ثم لبقية التجار بعد نافذة الأولوية. أغلقه لإرسال الطلب للجميع فورًا.",
    labelEn: "Founding traders get new requests first",
    descriptionEn: "A new request reaches founding traders first, everyone else after the priority window. Turn off to send to everyone at once.",
    defaultValue: "1",
  },
  {
    key: "market.priorityWindowMinutes",
    store: "system",
    type: "number",
    domain: "markets",
    label: "نافذة أولوية المؤسسين (دقائق)",
    description: "المدة التي ينفرد فيها المؤسسون بالطلب قبل بقية التجار. تنتهي مبكرًا إن اعتذر جميعهم.",
    labelEn: "Founding priority window (minutes)",
    descriptionEn: "How long founding traders have a request alone before the others. Ends early when they all declined.",
    defaultValue: "10",
    min: 1,
    max: 120,
  },
  {
    key: "market.priorityMinFounding",
    store: "system",
    type: "number",
    domain: "markets",
    label: "أقل عدد من المؤسسين لتأخير بقية التجار",
    description: "إن كان المؤسسون المطابقون للطلب أقل من هذا العدد يصل الطلب للجميع فورًا.",
    labelEn: "Min founding matches to hold the others back",
    descriptionEn: "With fewer matching founding traders than this the request goes to everyone at once.",
    defaultValue: "3",
    min: 1,
    max: 50,
  },
  // --------------------------------------- used market (used-market/used-policy.ts)
  {
    key: "usedMarket.enabled",
    store: "system",
    type: "boolean",
    tab: "usedMarket",
    domain: "markets",
    label: "تفعيل سوق المستعمل",
    description: "عند الإيقاف لا تُنشر إعلانات أو طلبات «مطلوب» جديدة، وتبقى الإعلانات المنشورة ظاهرة حتى تنتهي.",
    labelEn: "Enable the used market",
    descriptionEn: "When off, no new listings or wanted posts are published; live listings stay until they expire.",
    defaultValue: "1",
  },
  {
    key: "usedMarket.listingDays",
    store: "system",
    type: "number",
    tab: "usedMarket",
    domain: "markets",
    label: "مدة الإعلان (أيام)",
    description: "ينتهي الإعلان تلقائيًا بعدها، ويستطيع البائع تجديده.",
    labelEn: "Listing lifetime (days)",
    descriptionEn: "A listing expires after this period; the seller can renew it.",
    placeholder: "60",
    defaultValue: "60",
    min: 1,
    max: 365,
  },
  {
    key: "usedMarket.maxActive",
    store: "system",
    type: "number",
    tab: "usedMarket",
    domain: "markets",
    label: "حد الإعلانات النشطة لكل حساب",
    description: "حد واحد للجميع لمنع الإزعاج: أي حساب (عميل، فني، شركة، تاجر، مصنع) يبيع دون توثيق.",
    labelEn: "Active listings per account",
    descriptionEn: "One limit for everyone to prevent spam: any account (customer, technician, company, trader, factory) sells without verification.",
    placeholder: "30",
    defaultValue: "30",
    min: 1,
    max: 10000,
  },
  {
    key: "usedMarket.postsPerDay",
    store: "system",
    type: "number",
    tab: "usedMarket",
    domain: "markets",
    label: "حد الإعلانات الجديدة يوميًا لكل حساب",
    description: "أقصى عدد من الإعلانات الجديدة ينشرها الحساب يوميًا.",
    labelEn: "New listings per account per day",
    descriptionEn: "Maximum new listings an account may publish per day.",
    placeholder: "10",
    defaultValue: "10",
    min: 1,
    max: 1000,
  },
  {
    key: "usedMarket.safetyPolicy",
    store: "system",
    type: "text",
    tab: "usedMarket",
    domain: "markets",
    label: "سياسة قطع الأمان",
    description: "APPROVAL: إعلانات الأقسام المعلَّمة «قطع أمان» (من صفحة أقسام سوق المستعمل) تنتظر موافقة الإدارة قبل النشر، ويُشجَّع البائع على إرفاق شهادة فحص. BLOCK: يُمنع نشرها.",
    labelEn: "Safety parts policy",
    descriptionEn: "APPROVAL: listings in sections flagged as safety parts wait for admin approval (an inspection certificate is encouraged). BLOCK: they cannot be published.",
    placeholder: "APPROVAL",
    defaultValue: "APPROVAL",
    validate: validateSafetyPolicy,
  },
  {
    key: "usedMarket.wantedDays",
    store: "system",
    type: "number",
    tab: "usedMarket",
    domain: "markets",
    label: "مدة إعلان «مطلوب» (أيام)",
    description: "ينتهي إعلان «مطلوب» تلقائيًا بعد هذه المدة.",
    labelEn: "Wanted post lifetime (days)",
    descriptionEn: "A wanted post expires after this period.",
    placeholder: "30",
    defaultValue: "30",
    min: 1,
    max: 180,
  },
  {
    key: "usedMarket.wantedMaxOpen",
    store: "system",
    type: "number",
    tab: "usedMarket",
    domain: "markets",
    label: "حد إعلانات «مطلوب» المفتوحة لكل مستخدم",
    description: "أقصى عدد من إعلانات «مطلوب» المفتوحة في وقت واحد لكل مستخدم.",
    labelEn: "Open wanted posts per user",
    descriptionEn: "Maximum open wanted posts per user at a time.",
    placeholder: "5",
    defaultValue: "5",
    min: 1,
    max: 100,
  },
  {
    key: "usedMarket.wantedNotifyMax",
    store: "system",
    type: "number",
    tab: "usedMarket",
    domain: "markets",
    label: "أقصى عدد بائعين يُنبَّهون بإعلان «مطلوب»",
    description: "عدد البائعين المطابقين الذين يصلهم تنبيه بكل إعلان «مطلوب».",
    labelEn: "Sellers notified per wanted post",
    descriptionEn: "Matching sellers notified about each wanted post.",
    placeholder: "50",
    defaultValue: "50",
    min: 1,
    max: 1000,
  },
  {
    key: "usedMarket.revealsPerDay",
    store: "system",
    type: "number",
    tab: "usedMarket",
    domain: "markets",
    label: "حد كشف أرقام البائعين لكل مشترٍ يوميًا",
    description: "يحمي أرقام البائعين من الجمع الآلي.",
    labelEn: "Seller contact reveals per buyer per day",
    descriptionEn: "Protects seller numbers from scraping.",
    placeholder: "30",
    defaultValue: "30",
    min: 1,
    max: 1000,
  },
  {
    key: "usedMarket.featuredEnabled",
    store: "system",
    type: "boolean",
    tab: "usedMarket",
    domain: "markets",
    label: "الإعلانات المميزة (مرحلة لاحقة)",
    description: "تفعيل علامة «مميز». الدفع غير مفعّل بعد: الإدارة تميّز الإعلان يدويًا من صفحة الإعلان.",
    labelEn: "Featured listings (later phase)",
    descriptionEn: "Enables the «featured» badge. Payment is not built yet: admins feature a listing manually.",
    defaultValue: "0",
    profitSwitch: true,
  },
  {
    key: "usedMarket.featuredPrice",
    store: "system",
    type: "number",
    tab: "usedMarket",
    domain: "markets",
    label: "سعر تمييز الإعلان — مصر (ج.م)",
    description: "للمرحلة اللاحقة (الدفع لم يُبنَ بعد).",
    labelEn: "Featured listing price — Egypt (EGP)",
    descriptionEn: "For the later phase (payment not built yet).",
    placeholder: "0",
    defaultValue: "0",
    min: 0,
    max: 10000000,
  },
  {
    key: "usedMarket.featuredDays",
    store: "system",
    type: "number",
    tab: "usedMarket",
    domain: "markets",
    label: "مدة التمييز (أيام)",
    description: "مدة بقاء علامة «مميز» على الإعلان.",
    labelEn: "Featured duration (days)",
    descriptionEn: "How long the featured badge stays on a listing.",
    placeholder: "7",
    defaultValue: "7",
    min: 1,
    max: 90,
  },

  // =================================================================== cabin
  {
    key: "cabin_commission_rate",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "نسبة عمولة الكبائن (%)",
    description: "هامش يضاف إلى طلبات الكبائن المخصصة دون سقف (4 تعني 4%).",
    labelEn: "Cabin commission (%)",
    descriptionEn: "Uncapped markup on custom cabin orders (4 = 4%).",
    defaultValue: "4",
    min: 0,
    max: 100,
  },
  {
    key: "cabin_deposit_percent",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "نسبة عربون الكبائن",
    description: "العربون المطلوب قبل بدء التصنيع (0.4 تعني 40%). 0 يلغي العربون.",
    labelEn: "Cabin deposit",
    descriptionEn: "Deposit required before manufacturing starts (0.4 = 40%). 0 disables deposits.",
    defaultValue: "0.4",
    ...FRACTION,
  },
  {
    key: "cabin_chain_size",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "عدد المصانع في سلسلة الإسناد",
    description: "عدد المصانع التي يُعرض عليها طلب الكبينة بالترتيب قبل تصعيده إلى الإدارة.",
    labelEn: "Factories in the assignment chain",
    descriptionEn: "How many factories a cabin order is offered to, in order, before it escalates.",
    defaultValue: "4",
    min: 1,
    max: 20,
  },
  {
    key: "cabin_chain_max_spread_percent",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "أقصى فرق تكلفة داخل السلسلة (%)",
    description: "لا تزيد تكلفة أي مصنع في السلسلة على تكلفة الأول بأكثر من هذه النسبة، حتى لا يرفع مصنع مرتفع السعر سعر العميل.",
    labelEn: "Max cost spread in the chain (%)",
    descriptionEn: "No chain member may cost more than this share above the winner, so one expensive fallback cannot inflate the customer price.",
    defaultValue: "15",
    min: 0,
    max: 1000,
  },
  {
    key: "cabin_assign_timeout_hours",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "مهلة رد المصنع (ساعات)",
    description: "مدة قبول المصنع لطلب الكبينة أو رفضه قبل انتقاله إلى المصنع التالي.",
    labelEn: "Factory response timeout (hours)",
    descriptionEn: "Hours a factory has to accept or refuse a cabin order before it moves on.",
    defaultValue: "24",
    min: 1,
    max: 720,
  },
  {
    key: "cabin.depositHoldHours",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "مهلة دفع عربون الكابينة (ساعات)",
    description: "يُلغى طلب الكابينة تلقائيًا إذا لم يصل العربون ولم يُرفع إيصال خلال هذه المدة من تقديمه، مع تذكير قبلها بـ 24 ساعة و3 ساعات. 0 = بلا إلغاء تلقائي.",
    labelEn: "Cabin deposit payment window (hours)",
    descriptionEn: "An unpaid cabin order (no deposit, no receipt) is cancelled automatically after this many hours, with reminders 24 h and 3 h before. 0 = never.",
    defaultValue: "72",
    min: 0,
    max: 720,
  },
  {
    key: "cabin_weight_price",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "وزن السعر في اختيار المصنع",
    description: "وزن نسبي (لا يلزم أن يكون مجموع الأوزان 1).",
    labelEn: "Factory choice: price weight",
    descriptionEn: "Relative weight (weights need not sum to 1).",
    defaultValue: "0.45",
    min: 0,
    max: 100,
  },
  {
    key: "cabin_weight_reliability",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "وزن الموثوقية في اختيار المصنع",
    description: "وزن نسبي (لا يلزم أن يكون مجموع الأوزان 1).",
    labelEn: "Factory choice: reliability weight",
    descriptionEn: "Relative weight (weights need not sum to 1).",
    defaultValue: "0.2",
    min: 0,
    max: 100,
  },
  {
    key: "cabin_weight_leadtime",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "وزن مدة التصنيع في اختيار المصنع",
    description: "وزن نسبي (لا يلزم أن يكون مجموع الأوزان 1).",
    labelEn: "Factory choice: lead-time weight",
    descriptionEn: "Relative weight (weights need not sum to 1).",
    defaultValue: "0.15",
    min: 0,
    max: 100,
  },
  {
    key: "cabin_weight_capacity",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "وزن الطاقة الإنتاجية في اختيار المصنع",
    description: "وزن نسبي (لا يلزم أن يكون مجموع الأوزان 1).",
    labelEn: "Factory choice: capacity weight",
    descriptionEn: "Relative weight (weights need not sum to 1).",
    defaultValue: "0.1",
    min: 0,
    max: 100,
  },
  {
    key: "cabin_weight_rating",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "وزن التقييم في اختيار المصنع",
    description: "وزن نسبي (لا يلزم أن يكون مجموع الأوزان 1).",
    labelEn: "Factory choice: rating weight",
    descriptionEn: "Relative weight (weights need not sum to 1).",
    defaultValue: "0.1",
    min: 0,
    max: 100,
  },
  {
    key: "cabin_delivery_dispute_days",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "مهلة الاعتراض بعد تسليم الكبينة (أيام)",
    description: "يُحرَّر العربون المحجوز للمصنع تلقائيًا بعد هذه المدة من تأكيد العميل للتسليم إذا لم يفتح نزاعًا.",
    labelEn: "Cabin dispute window (days)",
    descriptionEn: "The held deposit is released to the factory this many days after the customer confirms delivery, unless a dispute is opened.",
    defaultValue: "3",
    min: 0,
    max: 90,
  },
  {
    key: "cabin_design_reminder_hours",
    store: "system",
    type: "number",
    domain: "cabin",
    label: "تذكير التصميم غير المكتمل (ساعات)",
    description: "يُذكَّر العميل مرة واحدة بتصميم الكبينة المسودة الذي لم يتحول إلى طلب بعد هذه المدة. 0 يوقف التذكير.",
    labelEn: "Unfinished design reminder (hours)",
    descriptionEn: "The customer is reminded once about a draft cabin design without an order after this many hours. 0 disables it.",
    defaultValue: "48",
    min: 0,
    max: 8760,
  },

  // ================================================================ projects
  {
    key: "elevator_calculator_rates",
    store: "system",
    type: "json",
    domain: "projects",
    label: "جدول أسعار حاسبة المصاعد",
    description: "أسعار البنود التي تستخدمها حاسبة أسعار المصاعد العامة. يُعدَّل من تبويب حاسبة الأسعار.",
    labelEn: "Elevator calculator rate card",
    descriptionEn: "Item rates used by the public elevator price calculator. Edited on the calculator tab.",
    defaultValue: "",
    adminHref: "/dashboard/settings?tab=calculator",
  },
  // ------------------------------------------------- tenders (tenders/tender-policy.ts)
  {
    key: "tenders.enabled",
    store: "system",
    type: "boolean",
    tab: "tenders",
    domain: "projects",
    label: "تفعيل المناقصات",
    description: "عند الإيقاف لا يمكن إنشاء مناقصات جديدة أو نشرها، وتستمر المناقصات المنشورة حتى موعدها.",
    labelEn: "Enable tenders",
    descriptionEn: "When off, no new tenders can be created or published; published ones run to their deadline.",
    defaultValue: "1",
  },
  {
    key: "tenders.creationFee",
    store: "system",
    type: "number",
    tab: "tenders",
    domain: "projects",
    label: "رسوم إنشاء المناقصة — مصر (ج.م)",
    description: "يدفعها العميل من محفظته أو بتحويل بنكي، ولا تُنشر المناقصة قبل تأكيد الدفع. تُرد تلقائيًا إلى محفظته إذا انتهت المناقصة دون عروض أو ألغاها قبل انضمام أي شركة. 0 = مجانًا.",
    labelEn: "Tender creation fee — Egypt (EGP)",
    descriptionEn: "Paid by the customer (wallet or bank transfer) before the tender is published; refunded if it ends without bids or is cancelled before any company joins. 0 = free.",
    placeholder: "0",
    defaultValue: "0",
    min: 0,
    max: 1000000,
    profitSwitch: true,
  },
  {
    key: "tenders.entryFee",
    store: "system",
    type: "number",
    tab: "tenders",
    domain: "projects",
    label: "رسوم دخول المناقصة — مصر (ج.م)",
    description: "تدفعها الشركة (أو التاجر في مناقصات التوريد) لرؤية الملف الكامل وتقديم عرض. تُثبَّت قيمتها لكل مناقصة لحظة نشرها. 0 = مجانًا.",
    labelEn: "Tender entry fee — Egypt (EGP)",
    descriptionEn: "Paid by the company (or trader for supply tenders) to see the full file and bid; fixed per tender when published. 0 = free.",
    placeholder: "0",
    defaultValue: "0",
    min: 0,
    max: 1000000,
    profitSwitch: true,
  },
  {
    key: "tenders.feesByCountry",
    store: "system",
    type: "textarea",
    tab: "tenders",
    domain: "projects",
    label: "الرسوم حسب الدولة (بعملة كل دولة)",
    description: "JSON بالرسوم لكل دولة بعملتها، مثل: {\"SA\":{\"creation\":200,\"entry\":100}}. الدولة غير المذكورة (غير مصر) لا تُقبل فيها مناقصات حتى تُضاف. ذكر EG هنا يتقدّم على الرسوم أعلاه.",
    labelEn: "Fees by country (local currency)",
    descriptionEn: "JSON of fees per country in its currency, e.g. {\"SA\":{\"creation\":200,\"entry\":100}}. Countries not listed (other than Egypt) accept no tenders until added; EG here overrides the fees above.",
    placeholder: "{\"SA\":{\"creation\":200,\"entry\":100}}",
    defaultValue: "",
    validate: validateFeesByCountry,
  },
  {
    key: "tenders.minDurationHours",
    store: "system",
    type: "number",
    tab: "tenders",
    domain: "projects",
    label: "أقل مدة للمناقصة (ساعات)",
    description: "أقل مدة بين وقت الإنشاء وآخر موعد لتقديم العروض.",
    labelEn: "Minimum tender duration (hours)",
    descriptionEn: "Shortest time between creation and the bid deadline.",
    placeholder: "24",
    defaultValue: "24",
    min: 1,
    max: 720,
  },
  {
    key: "tenders.maxDurationDays",
    store: "system",
    type: "number",
    tab: "tenders",
    domain: "projects",
    label: "أطول مدة للمناقصة (أيام)",
    description: "أقصى مدة بين وقت الإنشاء وآخر موعد لتقديم العروض.",
    labelEn: "Maximum tender duration (days)",
    descriptionEn: "Longest time between creation and the bid deadline.",
    placeholder: "90",
    defaultValue: "90",
    min: 1,
    max: 365,
  },
  {
    key: "tenders.followUpDays",
    store: "system",
    type: "number",
    tab: "tenders",
    domain: "projects",
    label: "متابعة «المشروع ماشي؟» بعد الترسية (أيام)",
    description: "بعد هذا العدد من الأيام من ترسية المناقصة يُسأل العميل والشركة الفائزة عن سير التنفيذ، ويُدعى كل منهما لتقييم الآخر (تقييم الشركة للعميل يظهر للشركات كمؤشر جدية العميل). 0 = إيقاف السؤال.",
    labelEn: "Post-award follow-up (days)",
    descriptionEn: "This many days after award, the customer and the winning company are asked how the work is going and invited to rate each other. 0 = off.",
    placeholder: "30",
    defaultValue: "30",
    min: 0,
    max: 365,
  },
  {
    key: "tenders.createPerDay",
    store: "system",
    type: "number",
    domain: "projects",
    label: "حد المناقصات الجديدة يوميًا لكل عميل",
    description: "أقصى عدد من المناقصات ينشئها العميل يوميًا.",
    labelEn: "New tenders per customer per day",
    descriptionEn: "Maximum tenders a customer may create per day.",
    defaultValue: "10",
    min: 1,
    max: 1000,
  },

  // =================================================================== money
  {
    key: "order_deposit_enabled",
    store: "system",
    type: "number",
    domain: "money",
    label: "السماح بدفع عربون لطلبات المتجر",
    description: "1: يستطيع العميل دفع عربون بدل المبلغ كاملًا. 0: تحويل المبلغ كاملًا فقط.",
    labelEn: "Allow store order deposits",
    descriptionEn: "1: a customer may pay a deposit instead of the full total. 0: full transfer only.",
    defaultValue: "1",
    min: 0,
    max: 1,
  },
  {
    key: "order_deposit_percent",
    store: "system",
    type: "number",
    domain: "money",
    label: "نسبة عربون طلبات المتجر",
    description: "حصة إجمالي الطلب التي تُدفع مقدمًا عند اختيار العربون (0.25 تعني 25%).",
    labelEn: "Store order deposit share",
    descriptionEn: "Share of the order total paid upfront when the customer picks a deposit (0.25 = 25%).",
    defaultValue: "0.25",
    ...FRACTION,
  },
  {
    key: "order_deposit_hold_hours",
    store: "system",
    type: "number",
    domain: "money",
    label: "مهلة انتظار تحويل العربون (ساعات)",
    description: "يُلغى الطلب المنتظر للعربون تلقائيًا بعد هذه المدة ويُحرَّر مخزون المورّد المحجوز. 0 = بلا انتهاء.",
    labelEn: "Deposit transfer hold (hours)",
    descriptionEn: "A deposit-held order is auto-cancelled after this many hours and reserved stock is released. 0 = never expire.",
    defaultValue: "72",
    min: 0,
    max: 8760,
  },
  {
    key: "platform_bank_details",
    store: "system",
    type: "json",
    domain: "money",
    label: "حساب المنصة البنكي وإنستاباي",
    description: "الحساب الذي تُحوَّل إليه العرابين وشحن المحافظ وسداد فواتير العمولات. يُعدَّل من تبويب النظام.",
    labelEn: "Platform bank / InstaPay account",
    descriptionEn: "Where deposits, wallet top-ups and commission invoices are transferred. Edited on the system tab.",
    defaultValue: "",
    adminHref: "/dashboard/settings?tab=system",
  },
  {
    key: "credit_limit_default_egp",
    store: "system",
    type: "number",
    domain: "money",
    label: "الحد الائتماني الافتراضي للتاجر (ج.م)",
    description: "أقصى رصيد عمولات مستحقة قبل إيقاف إسناد طلبات جديدة للتاجر. 0 يلغي الحد.",
    labelEn: "Default trader credit limit (EGP)",
    descriptionEn: "Maximum outstanding commission before a trader stops receiving new assignments. 0 = disabled.",
    defaultValue: "30000",
    min: 0,
    max: 100000000,
  },
  {
    key: "wallet_penalty_failed_delivery_egp",
    store: "system",
    type: "number",
    domain: "money",
    label: "غرامة فشل التسليم بخطأ العميل (ج.م)",
    description: "تُخصم من محفظة العميل عند فشل التسليم بسببه. 0 يوقف الغرامة التلقائية.",
    labelEn: "Failed delivery penalty (EGP)",
    descriptionEn: "Deducted from the customer's wallet when a delivery fails through their fault. 0 = no automatic penalty.",
    defaultValue: "0",
    min: 0,
    max: 1000000,
  },
  {
    key: "wallet_manual_entry_max",
    store: "system",
    type: "number",
    domain: "money",
    label: "سقف القيد اليدوي في المحفظة (ج.م)",
    description: "أقصى مبلغ لكل عملية يضيفها المسؤول يدويًا إلى محفظة أو يخصمها منها.",
    labelEn: "Manual wallet entry cap (EGP)",
    descriptionEn: "Maximum amount per manual admin credit or debit on a wallet.",
    defaultValue: "50000",
    min: 1,
    max: 100000000,
  },
  {
    key: "wallet_checkout_enabled",
    store: "system",
    type: "boolean",
    domain: "money",
    label: "الدفع من المحفظة عند الشراء",
    description: "عند التفعيل يستطيع العميل سداد العربون أو الطلب من رصيد محفظته.",
    labelEn: "Pay from wallet at checkout",
    descriptionEn: "When on, customers can pay a deposit or an order from their wallet balance.",
    defaultValue: "1",
  },

  // ============================================================ communication
  {
    key: "notifications.quietStartHour",
    store: "system",
    type: "number",
    domain: "communication",
    label: "بداية ساعات الهدوء (الساعة 0–23)",
    description: "من هذه الساعة بتوقيت بلد المستلم لا تُرسل رسائل واتساب أو تنبيهات مجدولة إلى الصباح. تنطبق على السوق والخدمات والمناقصات والكبائن وواتساب. تساوي بداية ونهاية الهدوء = لا ساعات هدوء.",
    labelEn: "Quiet hours start (hour 0–23)",
    descriptionEn: "From this hour in the recipient's country time zone, scheduled WhatsApp messages and prompts wait until morning. Applies to the market, services, tenders, cabins and WhatsApp. Equal start and end = no quiet hours.",
    defaultValue: "22",
    min: 0,
    max: 23,
  },
  {
    key: "notifications.quietEndHour",
    store: "system",
    type: "number",
    domain: "communication",
    label: "نهاية ساعات الهدوء (الساعة 0–23)",
    description: "عند هذه الساعة بتوقيت بلد المستلم تُستأنف الرسائل المؤجلة. إذا كانت أصغر من البداية فالنافذة تمتد عبر منتصف الليل (22 إلى 8 مثلًا).",
    labelEn: "Quiet hours end (hour 0–23)",
    descriptionEn: "At this hour in the recipient's country time zone, deferred messages resume. When smaller than the start, the window wraps midnight (e.g. 22 to 8).",
    defaultValue: "8",
    min: 0,
    max: 23,
  },

  // ================================================================ identity
  {
    key: "partners.autoApproveSuppliers",
    store: "system",
    type: "boolean",
    domain: "identity",
    label: "قبول طلبات الموردين الموثّقة الرقم تلقائيًا",
    description:
      "عند التفعيل يُفتح حساب المورد فور إرسال طلب انضمام برقم موبايل موثّق، ويبدأ الحساب «غير موثّق» حتى تراجعه الإدارة. مصانع الكبائن تبقى بموافقة يدوية دائمًا.",
    labelEn: "Auto-approve phone-verified supplier applications",
    descriptionEn:
      "When on, a supplier application sent with a verified mobile number opens the trader account at once, as UNVERIFIED until an admin reviews it. Cabin factories always stay manual.",
    defaultValue: "1",
  },
  {
    key: "customer_failed_warning_threshold",
    store: "system",
    type: "number",
    domain: "identity",
    label: "حد التحذير لفشل التسليم بخطأ العميل",
    description: "عدد مرات فشل التسليم بسبب العميل قبل تعليم حسابه بتحذير. 0 يوقف التحذير.",
    labelEn: "Customer warning threshold (failed deliveries)",
    descriptionEn: "Customer-fault failed deliveries before the account is flagged WARNING. 0 = off.",
    defaultValue: "2",
    min: 0,
    max: 100,
  },
  {
    key: "customer_failed_block_threshold",
    store: "system",
    type: "number",
    domain: "identity",
    label: "حد الحظر لفشل التسليم بخطأ العميل",
    description: "عدد مرات فشل التسليم بسبب العميل قبل حظر حسابه تلقائيًا. 0 يوقف الحظر.",
    labelEn: "Customer block threshold (failed deliveries)",
    descriptionEn: "Customer-fault failed deliveries before the account is auto-blocked. 0 = off.",
    defaultValue: "3",
    min: 0,
    max: 100,
  },

  // ---------------------------------------------------------------- analytics (usage tracking, docs/ANALYTICS.md)
  {
    key: "analytics.enabled",
    store: "system",
    type: "boolean",
    tab: "analytics",
    domain: "platform",
    label: "تسجيل أحداث الاستخدام",
    description: "عند الإيقاف لا تُسجَّل أحداث جديدة من التطبيقات أو الخادم. الصفقات المؤكدة نفسها تبقى محفوظة في جداولها.",
    labelEn: "Record usage events",
    descriptionEn: "When off, no new events are recorded from the apps or the server. Confirmed deals themselves stay in their own tables.",
    defaultValue: "1",
  },
  {
    key: "analytics.retentionDays",
    store: "system",
    type: "number",
    tab: "analytics",
    domain: "platform",
    label: "مدة الاحتفاظ بالأحداث (أيام)",
    description: "تُحذف الأحداث الأقدم تلقائيًا. القيمة الافتراضية 395 يومًا (سنة وشهر) للمقارنة السنوية.",
    labelEn: "Event retention (days)",
    descriptionEn: "Older events are deleted automatically. Default 395 days (a year and a month) for year-over-year comparison.",
    placeholder: "395",
    defaultValue: "395",
    min: 30,
    max: 1825,
  },
];

const REGISTRY_BY_KEY = new Map(SETTINGS_REGISTRY.map((d) => [d.key, d]));

export function getSettingDefinition(key: string): SettingDefinition | undefined {
  return REGISTRY_BY_KEY.get(key);
}

export function getPublicSettingKeys(): string[] {
  return SETTINGS_REGISTRY.filter((d) => d.isPublic).map((d) => d.key);
}

export function getSettingsForStore(store: SettingStore): SettingDefinition[] {
  return SETTINGS_REGISTRY.filter((d) => d.store === store);
}

/** The domain a definition is grouped under (old-shape entries: derived from `tab`). */
export function settingDomain(definition: SettingDefinition): SettingDomain {
  if (definition.domain) return definition.domain;
  if (definition.tab && TAB_DOMAIN[definition.tab]) return TAB_DOMAIN[definition.tab];
  return "platform";
}

/** True when a profit switch is set to charge (a non-switch is never "on"). */
export function isProfitSwitchOn(definition: SettingDefinition, value: string | undefined): boolean {
  if (!definition.profitSwitch) return false;
  const v = (value ?? "").trim();
  if (v === "") return false;
  const off = definition.profitOffValue ?? "0";
  if (definition.type === "number") return Number(v) !== Number(off);
  return v.toUpperCase() !== off.toUpperCase();
}

/**
 * The value used when nothing is stored: a legacy environment variable when the
 * definition names one and it holds a valid value, else the registry default.
 */
export function effectiveDefault(
  definition: SettingDefinition,
  env: Record<string, string | undefined> = process.env,
): string {
  if (definition.envFallback) {
    const fromEnv = (env[definition.envFallback] ?? "").trim();
    if (fromEnv !== "" && validateSettingValue(definition, fromEnv) === null) return fromEnv;
  }
  return definition.defaultValue ?? "";
}

/**
 * Validate a value against its declared type.
 *
 * Empty is always valid: every setting is optional, and clearing one is how an
 * admin hides a social icon or the WhatsApp button.
 *
 * @returns an Arabic error message, or null when the value is acceptable.
 */
export function validateSettingValue(
  definition: SettingDefinition,
  value: string,
): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (definition.validate) {
    const custom = definition.validate(trimmed);
    if (custom) return custom;
  }

  switch (definition.type) {
    case "email":
      return EMAIL_PATTERN.test(trimmed)
        ? null
        : `${definition.label}: صيغة البريد الإلكتروني غير صحيحة`;
    case "phone":
      return PHONE_PATTERN.test(trimmed)
        ? null
        : `${definition.label}: رقم الهاتف غير صحيح`;
    case "url":
      // A bare domain is what admins usually paste; accept it and let the
      // consumer add the scheme rather than rejecting a correct value.
      if (/^https?:\/\//i.test(trimmed)) {
        try {
          new URL(trimmed);
          return null;
        } catch {
          return `${definition.label}: الرابط غير صحيح`;
        }
      }
      return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(trimmed)
        ? null
        : `${definition.label}: الرابط غير صحيح`;
    case "number": {
      const n = Number(trimmed);
      if (!Number.isFinite(n)) return `${definition.label}: يجب أن تكون القيمة رقمًا`;
      if (definition.min !== undefined && n < definition.min) {
        return `${definition.label}: يجب ألا تقل القيمة عن ${definition.min}`;
      }
      if (definition.max !== undefined && n > definition.max) {
        return `${definition.label}: يجب ألا تزيد القيمة عن ${definition.max}`;
      }
      return null;
    }
    case "boolean":
      return trimmed === "0" || trimmed === "1"
        ? null
        : `${definition.label}: القيمة يجب أن تكون 0 أو 1`;
    case "select":
      return (definition.options ?? []).some((o) => o.value === trimmed)
        ? null
        : `${definition.label}: القيمة غير مسموح بها`;
    case "json":
      try {
        JSON.parse(trimmed);
        return null;
      } catch {
        return `${definition.label}: صيغة JSON غير صحيحة`;
      }
    default:
      return null;
  }
}
