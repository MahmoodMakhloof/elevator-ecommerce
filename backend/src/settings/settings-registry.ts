/**
 * The single source of truth for every admin-editable setting.
 *
 * Adding a knob is one entry here: the admin screen renders its input from
 * `type`, groups it by `tab`, validates it on save, and — only when `isPublic`
 * is true — exposes it to the storefront. Nothing else in the codebase needs to
 * know which table a key lives in.
 */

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
  | "boolean";

export interface SettingDefinition {
  key: string;
  store: SettingStore;
  type: SettingType;
  tab: SettingTabId;
  /** Arabic label shown in the admin UI. */
  label: string;
  /** Arabic help text under the input. */
  description?: string;
  placeholder?: string;
  /** Exposed anonymously through GET /public/site-config. */
  isPublic?: boolean;
  defaultValue?: string;
  /** Inclusive bounds for type "number" (checked on save). */
  min?: number;
  max?: number;
}

export type SettingTabId = "contact" | "company" | "services" | "pro";

export interface SettingTabDefinition {
  id: SettingTabId;
  label: string;
  description: string;
}

export const SETTING_TABS: SettingTabDefinition[] = [
  {
    id: "contact",
    label: "التواصل والسوشيال",
    description:
      "البيانات اللي بتظهر للعملاء في الموقع: التليفونات، واتساب، البريد، العنوان وحسابات السوشيال ميديا.",
  },
  {
    id: "company",
    label: "بيانات الشركة",
    description:
      "اسم الشركة وشعارها وبياناتها الرسمية — بتظهر على الفواتير وأذون التسليم وفي نتائج البحث.",
  },
  {
    id: "services",
    label: "الخدمات والمعاينات",
    description:
      "أسعار المعاينة لكل نوع خدمة (بتظهر للعملاء وقت الحجز)، ونسبة المقدم المطلوبة لبدء التنفيذ، ورقم الطوارئ.",
  },
  {
    id: "pro",
    label: "أسعار الفنيين والشركات",
    description:
      "خصم للفنيين والشركات الموثّقين على منتجات المتجر، تتحمّله مونترا بالتنازل عن جزء من عمولتها. لا يتغيّر ما يُدفع للمورّدين، ولا يُطبَّق على السوق المفتوح.",
  },
];

/**
 * Egyptian-friendly phone shape: digits, spaces, dashes and an optional +.
 * Deliberately loose — admins paste numbers in many shapes and a strict
 * pattern here blocks a real number more often than it catches a typo.
 */
const PHONE_PATTERN = /^\+?[\d\s()-]{7,20}$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s.]+\.[^@\s]+$/;

export const SETTINGS_REGISTRY: SettingDefinition[] = [
  // ---------------------------------------------------------------- contact
  {
    key: "contact.phonePrimary",
    store: "company",
    type: "phone",
    tab: "contact",
    label: "تليفون المبيعات",
    description: "الرقم الأساسي اللي بيظهر في الفوتر وعلى الفواتير.",
    placeholder: "+20 100 000 0000",
    isPublic: true,
  },
  {
    key: "contact.phoneSecondary",
    store: "company",
    type: "phone",
    tab: "contact",
    label: "تليفون إضافي",
    description: "اختياري — رقم تاني (خدمة عملاء أو أرضي).",
    placeholder: "+20 2 0000 0000",
    isPublic: true,
  },
  {
    key: "contact.whatsapp",
    store: "company",
    type: "phone",
    tab: "contact",
    label: "رقم واتساب",
    description:
      "بالكود الدولي من غير + أو مسافات (مثال: 201016180477). سيبه فاضي لو عايز تخفي زرار الواتساب من الموقع.",
    placeholder: "201016180477",
    isPublic: true,
  },
  {
    key: "contact.email",
    store: "company",
    type: "email",
    tab: "contact",
    label: "البريد الإلكتروني",
    description: "البريد العام للتواصل — بيظهر في الفوتر وعلى الفواتير.",
    placeholder: "info@montralift.com",
    isPublic: true,
  },
  {
    key: "contact.supportEmail",
    store: "company",
    type: "email",
    tab: "contact",
    label: "بريد الدعم والشكاوى",
    description: "اختياري — لو مختلف عن البريد العام.",
    placeholder: "support@montralift.com",
    isPublic: true,
  },
  {
    key: "contact.address",
    store: "company",
    type: "textarea",
    tab: "contact",
    label: "العنوان (عربي)",
    placeholder: "القاهرة، جمهورية مصر العربية",
    isPublic: true,
  },
  {
    key: "contact.addressEn",
    store: "company",
    type: "textarea",
    tab: "contact",
    label: "العنوان (إنجليزي)",
    description: "بيظهر للزوار اللي بيتصفحوا بالإنجليزي.",
    placeholder: "Cairo, Egypt",
    isPublic: true,
  },
  {
    key: "contact.businessHours",
    store: "company",
    type: "text",
    tab: "contact",
    label: "مواعيد العمل",
    placeholder: "السبت - الخميس، 9 ص إلى 6 م",
    isPublic: true,
  },
  {
    key: "contact.mapsUrl",
    store: "company",
    type: "url",
    tab: "contact",
    label: "رابط الموقع على خرائط جوجل",
    description: "لما يتحط، العنوان في الفوتر بيبقى لينك على الخريطة.",
    placeholder: "https://maps.app.goo.gl/...",
    isPublic: true,
  },
  {
    key: "contact.latitude",
    store: "company",
    type: "number",
    tab: "contact",
    label: "خط العرض (Latitude)",
    description: "لبيانات السيو المنظمة (LocalBusiness).",
    placeholder: "30.0444",
    isPublic: true,
  },
  {
    key: "contact.longitude",
    store: "company",
    type: "number",
    tab: "contact",
    label: "خط الطول (Longitude)",
    placeholder: "31.2357",
    isPublic: true,
  },
  {
    key: "social.facebook",
    store: "company",
    type: "url",
    tab: "contact",
    label: "فيسبوك",
    placeholder: "https://facebook.com/montralift",
    isPublic: true,
  },
  {
    key: "social.tiktok",
    store: "company",
    type: "url",
    tab: "contact",
    label: "تيك توك",
    placeholder: "https://tiktok.com/@montralift",
    isPublic: true,
  },
  {
    key: "social.instagram",
    store: "company",
    type: "url",
    tab: "contact",
    label: "انستجرام",
    placeholder: "https://instagram.com/montralift",
    isPublic: true,
  },
  {
    key: "social.youtube",
    store: "company",
    type: "url",
    tab: "contact",
    label: "يوتيوب",
    placeholder: "https://youtube.com/@montralift",
    isPublic: true,
  },
  {
    key: "social.linkedin",
    store: "company",
    type: "url",
    tab: "contact",
    label: "لينكد إن",
    placeholder: "https://linkedin.com/company/montralift",
    isPublic: true,
  },
  {
    key: "social.x",
    store: "company",
    type: "url",
    tab: "contact",
    label: "إكس (تويتر)",
    placeholder: "https://x.com/montralift",
    isPublic: true,
  },

  // ---------------------------------------------------------------- company
  {
    key: "company.name",
    store: "company",
    type: "text",
    tab: "company",
    label: "اسم الشركة",
    description: "بيظهر على الفواتير وأذون التسليم.",
    placeholder: "Montra",
    isPublic: true,
  },
  {
    key: "company.tagline",
    store: "company",
    type: "text",
    tab: "company",
    label: "الوصف المختصر",
    placeholder: "سوق قطع غيار وتجهيزات المصاعد",
    isPublic: true,
  },
  {
    key: "company.logo",
    store: "company",
    type: "image",
    tab: "company",
    label: "شعار الشركة",
    description: "بيظهر في رأس الفواتير وأذون التسليم.",
    isPublic: true,
  },
  {
    key: "company.website",
    store: "company",
    type: "url",
    tab: "company",
    label: "الموقع الإلكتروني",
    placeholder: "montralift.com",
    isPublic: true,
  },
  {
    key: "site.title",
    store: "company",
    type: "text",
    tab: "company",
    label: "عنوان الموقع",
    description: "بيظهر في تبويب المتصفح وفي نتائج البحث.",
    isPublic: true,
  },
  {
    key: "site.description",
    store: "company",
    type: "textarea",
    tab: "company",
    label: "وصف الموقع",
    description: "الوصف اللي بيظهر تحت عنوان الموقع في نتائج البحث.",
    isPublic: true,
  },
  {
    key: "company.commercialRegistry",
    store: "company",
    type: "text",
    tab: "company",
    label: "رقم السجل التجاري",
    description:
      "بيظهر في الصفحات القانونية فقط — الفواتير مصممة من غير بيانات ضريبية.",
    isPublic: false,
  },
  {
    key: "company.taxId",
    store: "company",
    type: "text",
    tab: "company",
    label: "الرقم الضريبي",
    description:
      "بيظهر في الصفحات القانونية فقط — الفواتير مصممة من غير بيانات ضريبية.",
    isPublic: false,
  },

  // --------------------------------------------------------------- services
  {
    key: "services.feeNewInstallation",
    store: "system",
    type: "number",
    tab: "services",
    label: "سعر معاينة التركيب الجديد (ج.م)",
    description: "بيدفعه العميل عشان يأكد حجز معاينة لتركيب أسانسير جديد، وبيتخصم من قيمة التنفيذ لو كمّل.",
    isPublic: true,
    defaultValue: "1500",
  },
  {
    key: "services.feeRepair",
    store: "system",
    type: "number",
    tab: "services",
    label: "سعر معاينة إصلاح عطل (ج.م)",
    isPublic: true,
    defaultValue: "500",
  },
  {
    key: "services.feeMaintenanceContract",
    store: "system",
    type: "number",
    tab: "services",
    label: "سعر معاينة عقد الصيانة الدورية (ج.م)",
    isPublic: true,
    defaultValue: "750",
  },
  {
    key: "services.feeModernization",
    store: "system",
    type: "number",
    tab: "services",
    label: "سعر معاينة التحديث والتجديد (ج.م)",
    isPublic: true,
    defaultValue: "1000",
  },
  {
    key: "services.depositPercent",
    store: "system",
    type: "number",
    tab: "services",
    label: "نسبة مقدم التنفيذ (%)",
    description: "النسبة الافتراضية من صافي عرض السعر اللي العميل بيدفعها عشان التنفيذ يبدأ. ممكن تتغير في كل عرض.",
    isPublic: true,
    defaultValue: "30",
  },
  {
    key: "services.emergencyPhone",
    store: "system",
    type: "phone",
    tab: "services",
    label: "رقم طوارئ الصيانة",
    description: "لو فاضي، الموقع بيستخدم تليفون المبيعات.",
    placeholder: "+20 100 000 0000",
    isPublic: true,
  },

  // ------------------------------------------- verified pro discount (store)
  // Read by PricingEngineService (pricing-engine/pro-discount.ts). Private.
  {
    key: "pro.discountEnabled",
    store: "system",
    type: "boolean",
    tab: "pro",
    label: "تفعيل خصم الفنيين والشركات",
    description:
      "عند التفعيل يرى الفني أو الشركة الموثّقة سعرًا أقل على منتجات المتجر بعد تسجيل الدخول، ويُحتسب الخصم نفسه عند إتمام الطلب.",
    defaultValue: "0",
  },
  {
    key: "pro.technicianCommissionWaiverPct",
    store: "system",
    type: "number",
    tab: "pro",
    label: "نسبة التنازل عن العمولة للفنيين (%)",
    description:
      "النسبة من عمولة مونترا على المنتج التي تُخصم من سعر الفني الموثّق. 0 = بلا خصم، 100 = التنازل عن العمولة كاملة (مع بقاء الحد الأدنى للهامش).",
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
    label: "نسبة التنازل عن العمولة للشركات (%)",
    description: "مثل نسبة الفنيين، لكنها تخص الشركات الموثّقة.",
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
    label: "الحد الأدنى لهامش مونترا بعد الخصم (% من سعر المورّد)",
    description:
      "لا ينزل سعر الفني أو الشركة عن سعر المورّد مضافًا إليه هذه النسبة، ولا عن الحد الأدنى العام للهامش في إعدادات التسعير أيهما أعلى. وتنطبق أيضًا بعد إضافة خصم نقاط الولاء.",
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
    label: "الحد الأقصى لمجموع خصم الفني ونقاط الولاء (%)",
    description:
      "يجتمع خصم الفني أو الشركة مع خصم نقاط الولاء، بشرط ألا يتجاوز مجموعهما هذه النسبة من السعر العادي للمنتجات. يُخفَّض خصم النقاط وحده عند التجاوز. 0 = بلا حد إضافي.",
    placeholder: "0",
    defaultValue: "0",
    min: 0,
    max: 100,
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

  switch (definition.type) {
    case "email":
      return EMAIL_PATTERN.test(trimmed)
        ? null
        : `${definition.label}: صيغة البريد الإلكتروني غير صحيحة`;
    case "phone":
      return PHONE_PATTERN.test(trimmed)
        ? null
        : `${definition.label}: رقم التليفون غير صحيح`;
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
      if (!Number.isFinite(n)) return `${definition.label}: لازم يكون رقم`;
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
    default:
      return null;
  }
}
