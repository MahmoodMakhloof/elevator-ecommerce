import { ServiceType } from '@prisma/client';
import { PlatformBankDetails } from '../../common/platform-settings.util';
import {
  SHIPPING_CLASS_DEFAULTS,
  SHIPPING_CLASS_ORDER,
  ShippingClass,
} from '../../shipping/shipping-class-defaults';

export const DEFAULT_SITE_URL = 'https://montralift.com';

/** Everything the bot may state about Montra, read from live settings. */
export interface CompanyFacts {
  name: string;
  siteUrl: string;
  phone: string;
  phoneSecondary: string;
  whatsapp: string;
  email: string;
  supportEmail: string;
  businessHours: string;
  address: string;
  emergencyPhone: string;
  /** Montra books and carries out the work itself (off since 2026-12-06: service-requests/managed-services.ts). */
  managedServices: boolean;
  returnWindowDays: number;
  vatPercent: number;
  serviceFees: Record<ServiceType, number>;
  /** Percent points, e.g. 30. */
  serviceDepositPercent: number;
  /** Fraction, e.g. 0.4. 0 = no cabin deposit. */
  cabinDepositPercent: number;
  /** 0 = held orders never expire. */
  orderHoldHours: number;
  payment: {
    depositEnabled: boolean;
    /** Fraction, e.g. 0.25. */
    depositPercent: number;
    bank: PlatformBankDetails | null;
    /** Already validated; null when unset or unsafe. */
    instapayLink: string | null;
  };
  shippingRanges: Record<ShippingClass, [number, number]>;
}

export const COMPANY_INFO_TOPICS = [
  'payment',
  'shipping',
  'returns_warranty',
  'quotes',
  'services',
  'used_market',
  'cabins',
  'studio',
  'projects',
  'platform',
  'join',
  'contact',
] as const;
export type CompanyInfoTopic = (typeof COMPANY_INFO_TOPICS)[number];

export const isCompanyInfoTopic = (t: unknown): t is CompanyInfoTopic =>
  typeof t === 'string' && (COMPANY_INFO_TOPICS as readonly string[]).includes(t);

const SERVICE_ORDER: ServiceType[] = ['NEW_INSTALLATION', 'REPAIR', 'MAINTENANCE_CONTRACT', 'MODERNIZATION'];
const SERVICE_LABELS: Record<ServiceType, string> = {
  NEW_INSTALLATION: 'تركيب مصعد جديد',
  REPAIR: 'إصلاح عطل',
  MAINTENANCE_CONTRACT: 'عقد صيانة دورية',
  MODERNIZATION: 'تحديث وتجديد',
};
const SHIPPING_LABELS: Record<ShippingClass, string> = {
  SMALL: 'صغير (قطع خفيفة لحد حوالي 25 كجم)',
  MEDIUM: 'متوسط (لحد حوالي 250 كجم)',
  LARGE: 'كبير (لحد حوالي طن)',
  VERY_LARGE: 'كبير جداً (ماكينات وكبائن وأحمال أتقل)',
};

const pct = (fraction: number) => Math.round(fraction * 100);
const days = (n: number) => `${n} ${n >= 3 && n <= 10 ? 'أيام' : 'يوم'}`;
const egp = (n: number) => `${Math.round(n).toLocaleString('en-US')} ج.م`;
type Line = string | false | null | undefined | { opt: string };

/** Max characters of the rendered card / of one get_company_info topic. */
export const CARD_MAX_CHARS = 1150;
export const TOPIC_MAX_CHARS = 1400;

/**
 * Joins lines; while the result exceeds `max`, drops the LAST optional line
 * ({ opt }) until it fits. Whole lines only, so a URL is never cut in half.
 */
function fit(lines: Line[], max: number): string {
  const render = (ls: Line[]) =>
    ls
      .map((l) => (l && typeof l === 'object' ? l.opt : l))
      .filter(Boolean)
      .join('\n');
  let cur = lines.filter((l) => l && (typeof l !== 'object' || l.opt));
  let text = render(cur);
  while (text.length > max) {
    let idx = -1;
    for (let i = cur.length - 1; i >= 0; i--) {
      if (typeof cur[i] === 'object') {
        idx = i;
        break;
      }
    }
    if (idx < 0) break;
    cur = cur.filter((_, i) => i !== idx);
    text = render(cur);
  }
  return text;
}

const cap = (s: string, n: number) => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n).trim() : t;
};

/** Bounds every admin free-text field so the card/topic budgets hold. Idempotent. */
export function clampFacts(f: CompanyFacts): CompanyFacts {
  const b = f.payment.bank;
  return {
    ...f,
    name: cap(f.name, 30) || 'Montra',
    phone: cap(f.phone, 20),
    phoneSecondary: cap(f.phoneSecondary, 20),
    whatsapp: cap(f.whatsapp, 20),
    email: cap(f.email, 60),
    supportEmail: cap(f.supportEmail, 60),
    businessHours: cap(f.businessHours, 60),
    address: cap(f.address, 100),
    emergencyPhone: cap(f.emergencyPhone, 20),
    payment: {
      ...f.payment,
      bank: b
        ? {
            ...b,
            bankName: cap(b.bankName, 40),
            accountName: cap(b.accountName, 50),
            accountNumber: cap(b.accountNumber, 34),
            iban: cap(b.iban, 34),
            instapay: cap(b.instapay, 50),
            notes: cap(b.notes, 120),
          }
        : b,
      instapayLink: f.payment.instapayLink && f.payment.instapayLink.length <= 200 ? f.payment.instapayLink : null,
    },
  };
}

export function normalizeSiteUrl(raw?: string): string {
  const t = (raw ?? '').trim();
  if (!t) return DEFAULT_SITE_URL;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === 'https:' || u.protocol === 'http:' ? `${u.protocol}//${u.host}` : DEFAULT_SITE_URL;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export function resolveShippingRanges(raw: unknown): Record<ShippingClass, [number, number]> {
  const out = { ...SHIPPING_CLASS_DEFAULTS };
  const configured =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as { defaults?: Record<string, unknown> }).defaults : null;
  for (const c of SHIPPING_CLASS_ORDER) {
    const r = configured?.[c];
    if (
      Array.isArray(r) &&
      r.length === 2 &&
      r.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) &&
      r[1] >= r[0]
    ) {
      out[c] = [r[0], r[1]];
    }
  }
  return out;
}

function paymentLine(f: CompanyFacts): string {
  const choice = f.payment.depositEnabled
    ? `: المبلغ كامل، أو عربون ${pct(f.payment.depositPercent)}% والباقي كاش عند الاستلام.`
    : ' بالمبلغ كامل.';
  const link = f.payment.instapayLink ? ` رابط الدفع بإنستاباي: ${f.payment.instapayLink}` : '';
  return `الدفع في المتجر: كل طلب لازم يتدفع مقدماً بتحويل بنكي أو إنستاباي لحساب ${f.name}${choice} في عروض التجار الدفع للتاجر.${link}`;
}

/** ≤ ~300 tokens. Goes AFTER the static prompt, BEFORE the per-request memory block. */
export function renderCompanyCard(raw: CompanyFacts): string {
  const f = clampFacts(raw);
  const site = f.siteUrl;
  const contact = [f.phone && `تليفون: ${f.phone}`, f.whatsapp && `واتساب: ${f.whatsapp}`, f.email && `بريد: ${f.email}`]
    .filter(Boolean)
    .join(' | ');
  return fit([
    `## بطاقة ${f.name} (بيانات حية — المصدر الوحيد للأرقام والسياسات)`,
    `- الموقع: ${site}`,
    contact && { opt: `- ${contact}` },
    f.businessHours && { opt: `- مواعيد العمل: ${f.businessHours}` },
    `- في ${f.name}: قطع غيار (${site}/categories)، عروض أسعار من التجار (${site}/market)، فنيون وشركات للتركيب والإصلاح والصيانة (${site}/technicians/request)، بيع وشراء المستعمل (${site}/used)، تصميم الكبائن (${site}/studio)، مشروعات وقوائم كميات (${site}/projects/new)، أدلة صيانة (${site}/guides)، أكواد أعطال (${site}/fault-codes).`,
    `- ${paymentLine(f)}`,
    `- الإرجاع: خلال ${days(f.returnWindowDays)} من الاستلام (${site}/warranty).`,
    `- الفواتير شاملة ضريبة القيمة المضافة ${f.vatPercent}%.`,
    '- التفاصيل بأداة get_company_info، وكل صفحات المنصة بالموضوع platform.',
  ], CARD_MAX_CHARS);
}

function bankLine(f: CompanyFacts): string {
  const b = f.payment.bank;
  if (!b || !b.isConfigured) return '- بيانات حساب التحويل بتظهر في صفحة الطلب بعد تأكيده.';
  const parts = [
    `البنك: ${b.bankName}`,
    `اسم الحساب: ${b.accountName}`,
    `رقم الحساب: ${b.accountNumber}`,
    b.iban && `IBAN: ${b.iban}`,
    b.instapay && `إنستاباي: ${b.instapay}`,
  ].filter(Boolean);
  return `- بيانات التحويل: ${parts.join('، ')}`;
}

export function renderCompanyInfo(topic: CompanyInfoTopic, raw: CompanyFacts): string {
  const f = clampFacts(raw);
  const join = (lines: Line[]) => fit(lines, TOPIC_MAX_CHARS);
  const site = f.siteUrl;
  switch (topic) {
    case 'payment': {
      const p = f.payment;
      return join([
        `طرق الدفع في متجر ${f.name} (لو اخترت عرض تاجر أو فني، الاتفاق والدفع معاه مباشرة):`,
        p.depositEnabled
          ? '- كل طلب قطع غيار جديد لازم يتدفع مقدماً بتحويل بنكي أو إنستاباي (المبلغ كامل أو عربون).'
          : '- كل طلب قطع غيار جديد لازم يتدفع مقدماً بتحويل بنكي أو إنستاباي (المبلغ كامل).',
        `- التحويل لحساب ${f.name}، وبعدها ترفع صورة إيصال التحويل من صفحة الطلب (${site}/orders).`,
        '- التحويل بيغطي ثمن المنتجات بس؛ مصاريف الشحن بتدفعها للمندوب عند الاستلام بفاتورة شحن منفصلة.',
        p.depositEnabled
          ? `- تقدر تختار: تدفع المبلغ كامل، أو عربون ${pct(p.depositPercent)}% من إجمالي الطلب والباقي كاش عند الاستلام.`
          : '- الدفع بالمبلغ كامل.',
        '- الطلب بيتجهز بعد ما فريقنا يأكد وصول التحويل.',
        f.orderHoldHours > 0 && { opt: `- لو ماترفعش إيصال التحويل خلال ${f.orderHoldHours} ساعة من الطلب، الطلب بيتلغي تلقائياً.` },
        bankLine(f),
        p.instapayLink && `- رابط الدفع بإنستاباي: ${p.instapayLink}`,
        p.bank?.notes && { opt: `- ملاحظة: ${p.bank.notes}` },
        `- الفواتير شاملة ضريبة القيمة المضافة ${f.vatPercent}%.`,
        { opt: '- الكبائن والخدمات ليها نظام دفع خاص (الموضوع cabins أو services).' },
      ]);
    }
    case 'shipping':
      return join([
        `الشحن في ${f.name}:`,
        '- مصاريف الشحن مش بتتدفع مع الطلب: بتتحدد لما الطلب يتشحن، حسب حجم الشحنة (فئة الشحن) والمسافة لمحافظة التوصيل، من أسعار الشحن المعتمدة عندنا.',
        '- بيوصلك إشعار بالمبلغ وفاتورة شحن منفصلة، وبتدفعها للمندوب عند الاستلام.',
        '- نطاقات عامة لكل فئة (المحافظة بتفرق):',
        ...SHIPPING_CLASS_ORDER.map((c) => {
          const [min, max] = f.shippingRanges[c];
          return `  • ${SHIPPING_LABELS[c]}: من ${egp(min)} لـ ${egp(max)}`;
        }),
        '- ماعندناش مدة توصيل ثابتة نوعد بيها؛ الموعد بيتحدد مع كل طلب وبتتابعه من صفحة الطلب.',
        `- متابعة الطلبات: ${site}/orders`,
      ]);
    case 'returns_warranty':
      return join([
        `الإرجاع والضمان في ${f.name}:`,
        `- تقدر تطلب إرجاع أي قطعة خلال ${days(f.returnWindowDays)} من الاستلام لو معيوبة أو تالفة أو مش مطابقة للمواصفات المعلنة.`,
        '- الاستبدال (لو القطعة سليمة بس مش مناسبة، مقاس أو موديل مختلف) في نفس المدة، بشرط تكون بحالتها الأصلية وبغلافها.',
        '- مش بيدخل في الإرجاع: التلف من سوء التركيب أو الاستخدام بعد الاستلام، والقطع اللي اتفتحت أو اتركبت أو اتعدّل عليها (إلا العيوب المصنعية)، والطلبات بعد انتهاء المدة.',
        `- إزاي: من صفحة طلباتك (${site}/orders) اختار الطلب واضغط «طلب إرجاع»، وتابع طلبات الإرجاع من ${site}/returns.`,
        `- ${f.name} بتتابع أي مشكلة بنفسها لحد ما تتحل، وبنتابع الموضوع معاك مباشرة.`,
        `- تفاصيل الضمان والشروط: ${site}/warranty`,
      ]);
    case 'quotes':
      return join([
        `عروض الأسعار من التجار في ${f.name} — الطلب من ${site}/market`,
        '- الطلب مجاني ومن غير رسوم خدمة. ممكن يكون فيه أكتر من قطعة، بصور ومواصفات، ولقطع مش موجودة في الكتالوج كمان.',
        '- بيوصل للتجار اللي شغالين في نفس القسم، وكل تاجر بيبعت عرضه: السعر والضمان ومدة التوريد، وبيوصل إشعار بكل عرض.',
        '- العميل بيقارن ويختار، ويدوس «تواصل» فيظهر رقم التاجر، ويتفق ويدفع له مباشرة، ويقيّمه بعدها. أرقام التجار مش بتظهر غير كده.',
        `- قطع الكتالوج اللي من غير سعر بتتضاف للسلة، وتتبعت كلها طلب واحد من ${site}/cart/quote`,
        `- متابعة الطلبات والعروض: ${site}/market/requests — لمشروع كامل: مناقصة ${site}/tenders/new`,
      ]);
    case 'join':
      return join([
        `الانضمام لـ ${f.name}:`,
        `- تاجر قطع غيار أو مصنع كبائن: من ${site}/join يكتب بيانات الشركة ورقم الموبايل والأقسام. بعدها بتوصله طلبات العملاء، ويبعت عروضه من لوحة التاجر أو تطبيق الأعمال.`,
        `- فني أو شركة تركيب وصيانة: يسجّل من ${site}/register ويختار «فني» أو «شركة»، ويرفع أوراق التوثيق من ${site}/profile/verification. بعد الموافقة يكمّل ملفه (الخدمات والمناطق)، فتوصله الطلبات ويبعت عروضه برسومه وأسعاره.`,
        '- شارة «موثّق» بتظهر بعد مراجعة البيانات، والعملاء بيقيّموا بعد التعامل.',
        `- إزاي ${f.name} بتشتغل: ${site}/how-it-works`,
      ]);
    case 'services':
      // The open market (owner, 2026-12-06): Montra does not do the work and takes no fee for it.
      if (!f.managedServices) {
        return join([
          `الفنيون والشركات في ${f.name} — الطلب من ${site}/technicians/request`,
          `- ${f.name} مش بتركّب ولا بتصين بنفسها ومش بتاخد رسوم خدمة من العميل: الطلب بيوصل للفنيين والشركات الموثّقين في المنطقة، وكل واحد بيبعت عرضه برسوم الزيارة والسعر اللي هو بيحددهم.`,
          '- أنواع الطلب: تركيب مصعد جديد، إصلاح عطل، صيانة، تحديث وتجديد. عقد الصيانة الدورية مع شركة مش فني.',
          '- اللي بيتكتب في الطلب: نوع الخدمة، المحافظة، عدد الأدوار والحمولة والماركة لو معروفة، وصف المطلوب، وصور لو فيه.',
          '- العميل بيقارن العروض والتقييمات، ويختار، ويكشف الرقم، ويتفق ويدفع للي اختاره مباشرة، ويقيّمه بعد الشغل.',
          `- متابعة الطلبات والعروض: ${site}/technicians/jobs — عقود الصيانة: ${site}/technicians/contracts — دليل الفنيين والشركات: ${site}/technicians`,
          `- مشروع كبير: مناقصة عروضها مقفولة وبتتفتح كلها في ميعاد واحد ${site}/tenders/new`,
          `- سعر تقريبي لأسانسير جديد أو للصيانة الشهرية من غير تسجيل: حاسبة سعر الأسانسير ${site}/elevator-price-calculator`,
        ]);
      }
      return join([
        `خدمات المصاعد من ${f.name} — الحجز من ${site}/services/book`,
        '- رسوم المعاينة الأساسية لكل نوع خدمة:',
        ...SERVICE_ORDER.map((t) => `  • ${SERVICE_LABELS[t]}: ${egp(f.serviceFees[t])}`),
        '- دي الرسوم الأساسية، وممكن تختلف حسب المحافظة؛ الرسوم النهائية بتظهر وقت الحجز بعد اختيار المحافظة.',
        '- بعد المعاينة بيوصلك عرض سعر للتنفيذ، ورسوم المعاينة بتتخصم من قيمة التنفيذ لو كمّلت.',
        `- لبدء التنفيذ بتدفع مقدم ${f.serviceDepositPercent}% من صافي العرض (النسبة النهائية مكتوبة في العرض نفسه).`,
        `- عقد الصيانة بيتفعّل بعد تأكيد المقدم: فاتورة شهرية بتدفعها تحويل ورفع إيصال، وزيارات صيانة بتقاريرها — كله بيتابع من ${site}/maintenance`,
        f.emergencyPhone && { opt: `- طوارئ الأعطال: ${f.emergencyPhone}` },
        `- صفحات: كل الخدمات ${site}/services — التركيب ${site}/services/installation — الصيانة ${site}/services/maintenance — متابعة طلبات الخدمة ${site}/service-requests`,
        `- سعر تقريبي لأسانسير جديد أو للصيانة الشهرية من غير تسجيل: حاسبة سعر الأسانسير ${site}/elevator-price-calculator (السعر النهائي بعد المعاينة).`,
      ]);
    case 'used_market':
      return join([
        `سوق المستعمل في ${f.name} — ${site}/used`,
        `- أي حد مسجّل يقدر يبيع أو يشتري قطعة أو معدة مصاعد مستعملة أو فائض مخزون. البيع من ${site}/used/new: صور، القسم، عنوان، وصف وسعر.`,
        '- إعلانات قطع الأمان (زي الحبال والجفرنير والبراشوت) بتتراجع قبل ما تظهر.',
        `- المشتري بيدوس «تواصل» فيظهر له رقم البايع، والاتفاق والدفع بينهم مباشرة. ${f.name} مش طرف في البيع: عاين القطعة قبل ما تدفع.`,
        `- مش لاقي اللي عايزه؟ إعلان «مطلوب» من ${site}/used/wanted/new — إعلاناتك: ${site}/used/mine`,
      ]);
    case 'cabins':
      return join([
        `تصميم الكابينة مع ${f.name} — ابدأ من استوديو الكبائن ${site}/studio`,
        '- بتختار المقاسات والخامات والتشطيبات في الاستوديو، والسعر التقديري بيظهرلك قبل الطلب، أو تطلب بالتصميم عروض أسعار من مصانع الكبائن الموثّقة مجانًا.',
        f.cabinDepositPercent > 0
          ? `- لتأكيد الطلب بتدفع عربون ${pct(f.cabinDepositPercent)}% من سعر الكابينة تحويل بنكي أو إنستاباي لحساب ${f.name}، والباقي كاش عند الاستلام.`
          : '- طريقة الدفع بتظهر في صفحة الطلب قبل التأكيد.',
        `- المصنع بيصنّع الكابينة ويشحنها، والتركيب مش داخل: بيعمله فني أو شركة تختارهم من ${site}/technicians/request`,
        '- مدة التصنيع بتتحدد مع كل طلب.',
        `- متابعة طلبات الكبائن: ${site}/cabin-orders`,
      ]);
    case 'studio':
      return join([
        `استوديو الكبائن من ${f.name} — ${site}/studio`,
        '- بتصمم كابينة المصعد بنفسك وتشوفها ثلاثي الأبعاد: ركاب، سرير (مستشفيات)، بضائع، أو مصعد منزلي.',
        `- تبدأ من تصميم جاهز من تصميمات ${f.name} أو من كابينة فاضية، وتختار: المقاس والحمولة، الأبواب وطريقة فتحها، الحوائط، السقف والإضاءة، الأرضية، لوحة التحكم ومكانها، والإكسسوارات (الدرابزين والمراية) ومكانها.`,
        '- وضعين: «بسيط» لأي عميل، و«احترافي» للمهندسين وفيه فحص هندسي للمساحة والحمولة والأبواب.',
        '- السعر التقديري بيتحدّث مع كل تعديل، والسعر النهائي بيتأكد عند الطلب.',
        `- بحساب عميل تقدر تحفظ تصميماتك (${site}/studio/designs)، وتشارك التصميم برابط للعرض بس من غير سعر، وتنزّل ملف مواصفات PDF أو رسم CAD.`,
        `- لما تطلب التصميم بيتحول لطلب كابينة تتابعه من ${site}/cabin-orders، وطريقة الدفع في الموضوع cabins.`,
      ]);
    case 'projects':
      return join([
        `أداة قوائم الكميات (مجانية) من ${f.name} — جرّبها من ${site}/projects/tool أو احفظ مشروع من ${site}/projects/new`,
        '- لو عندك مشروع (عمارة أو أكتر من مصعد أو تجهيز كامل)، املأ المواصفات وتطلعلك قائمة مواد (BOM) تقدر تعدّلها.',
        '- القائمة تتصدّر Excel، أو تشتري المتوفر من المتجر، أو تطلب عروض أسعار من التجار في السوق المفتوح، أو تحوّلها لمناقصة.',
        `- ${f.name} مش بتسعّر المشروع بنفسها ولا بتعمل ترسية: انت اللي بتختار.`,
        `- مشروعاتك المحفوظة: ${site}/projects`,
        f.phone && { opt: `- للاستفسار: ${f.phone}` },
      ]);
    case 'platform':
      return join([
        `صفحات ${f.name} للعملاء:`,
        `- قطع الغيار: الفئات ${site}/categories — كل القطع ${site}/items — دليل الأسعار ${site}/prices`,
        `- عروض أسعار قطع من التجار (الطلب مجاني) ${site}/market`,
        `- فني أو شركة (تركيب، إصلاح، صيانة، تحديث): الطلب ${site}/technicians/request — الدليل ${site}/technicians`,
        `- سوق المستعمل ${site}/used — بيع مستعمل ${site}/used/new`,
        `- أدلة صيانة وأعطال المصاعد ${site}/guides — أكواد الأعطال ${site}/fault-codes — المقالات ${site}/blog`,
        `- حاسبة سعر الأسانسير (تركيب جديد وصيانة شهرية) ${site}/elevator-price-calculator`,
        `- استوديو تصميم الكبائن ${site}/studio`,
        `- المشروعات وقوائم الكميات ${site}/projects — مناقصة ${site}/tenders/new`,
        `- كل طلباتك وعروضها ${site}/requests — طلبات المتجر ${site}/orders — الإرجاع ${site}/returns — الضمان ${site}/warranty`,
        `- المحفظة (رصيدك وشحنه بتحويل) ${site}/wallet — مكافآت ${f.name} (خصم تلقائي حسب مشترياتك) ${site}/rewards`,
        `- الدعم والشكاوى ${site}/support — إزاي المنصة بتشتغل ${site}/how-it-works`,
        '- صفحات الطلبات والمحفظة والدعم محتاجة تسجيل دخول.',
      ]);
    case 'contact': {
      const wa = f.whatsapp.replace(/\D/g, '');
      return join([
        `التواصل مع ${f.name}:`,
        f.phone && `- تليفون: ${f.phone}`,
        f.phoneSecondary && { opt: `- تليفون إضافي: ${f.phoneSecondary}` },
        wa && `- واتساب: https://wa.me/${wa}`,
        f.email && `- البريد: ${f.email}`,
        f.supportEmail && f.supportEmail !== f.email && `- بريد الدعم والشكاوى: ${f.supportEmail}`,
        f.businessHours && { opt: `- مواعيد العمل: ${f.businessHours}` },
        f.address && { opt: `- العنوان: ${f.address}` },
        f.managedServices && f.emergencyPhone && { opt: `- طوارئ أعطال المصاعد: ${f.emergencyPhone}` },
        `- تذاكر الدعم والشكاوى من حسابك: ${site}/support`,
        `- الموقع: ${site}`,
      ]);
    }
  }
}
