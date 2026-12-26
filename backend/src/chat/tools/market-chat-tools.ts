/**
 * WhatsApp bot tools for the open market and «اطلب فني» (COMPLETE-MARKET).
 * Declarations + pure argument cleaning (spec: market-chat-tools.spec.ts); the
 * service (market-chat-tools.service.ts) binds them to the chat that is
 * talking: the model passes arguments, never a user id.
 *
 * Safety (same rules as the other bot tools):
 *  - every tool acts for the account of the number that is writing (whatsapp-link.service.ts,
 *    accountForChat); a number without an account gets one when it asks for something;
 *  - nothing is posted without the customer's explicit «تمام»: prepare_* only
 *    stores a draft (30 minutes, bound to this chat) and returns a summary; the
 *    confirm_* tool posts that exact draft once, and only after the customer
 *    sent a new message since the draft was made (server-side: the model cannot
 *    prepare and confirm within one turn — `confirmAllowed`);
 *  - the bot never asks the customer to open a control panel or enter the
 *    machine room / pit / car top (photos from there come from their technician).
 */
import type { ToolDeclaration } from './tool-declarations';

export const DRAFT_TTL_MS = 30 * 60_000;
export const MAX_CHAT_PHOTOS = 6;
/** Photos sent in the chat within this window can be attached. */
export const CHAT_PHOTO_WINDOW_MS = 2 * 3_600_000;

export const MARKET_CHAT_TOOL_DECLARATIONS: ToolDeclaration[] = [
  {
    name: 'prepare_quote_request',
    description:
      'جهّز طلب عرض سعر في السوق المفتوح (التجار بيبعتوا أسعارهم) من كلام العميل: كل قطعة سطر بالاسم والكمية. الصور اللي العميل بعتها في الشات بتتضاف تلقائياً. لو ناقص الدولة أو القسم، الأداة بترجع needs وتسأل العميل. بترجع ملخص ومعرّف مسودة: اعرض الملخص واسأل العميل "أنشر الطلب؟" — ماتنشرش غير بعد موافقة صريحة.',
    parameters: {
      type: 'object',
      properties: {
        lines: {
          type: 'array',
          description: 'القطع المطلوبة (سطر لكل قطعة، حتى 30)',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'اسم القطعة كما قاله العميل، أو اسمها في الكتالوج لو منه' },
              itemId: { type: 'string', description: 'معرّف القطعة لو من الكتالوج (من نتيجة البحث أو من رابطها)' },
              quantity: { type: 'number', description: 'الكمية (افتراضي 1)' },
              brand: { type: 'string', description: 'الماركة إن وُجدت' },
              partNumber: { type: 'string', description: 'رقم القطعة المكتوب عليها إن وُجد' },
              notes: { type: 'string', description: 'مواصفات إضافية' },
            },
            required: ['name'],
          },
        },
        description: { type: 'string', description: 'وصف عام اختياري (ماركة المصعد، الحالة...)' },
        countryCode: { type: 'string', description: 'دولة التسليم ISO2 (مثلاً EG). اسأل العميل لو مش معروفة.' },
        city: { type: 'string', description: 'المدينة (اختياري)' },
        category: { type: 'string', description: 'قسم القطعة بالعربي كما في list_categories، أو "unknown" لو العميل مش عارف' },
        acceptUsed: { type: 'boolean', description: 'العميل يقبل قطع مستعملة (اسأله)' },
        useChatPhotos: { type: 'boolean', description: 'إرفاق الصور اللي اتبعتت في الشات (افتراضي نعم)' },
      },
      required: ['lines'],
    },
  },
  {
    name: 'confirm_quote_request',
    description: 'انشر طلب عرض السعر اللي اتجهّز بـ prepare_quote_request. استخدمها بس بعد ما العميل يوافق صراحة على الملخص.',
    parameters: { type: 'object', properties: { draftId: { type: 'string', description: 'معرّف المسودة (اختياري: من غيره بتتنشر آخر مسودة في الشات)' } } },
  },
  {
    name: 'prepare_technician_request',
    description:
      'جهّز طلب «اطلب فني» (فنيين وشركات يبعتوا عروض زيارة/إصلاح). بترجع needs لو ناقص نوع الخدمة أو الدولة، وإلا ملخص ومعرّف مسودة: اعرض الملخص واسأل العميل يأكد قبل النشر. في حالة احتجاز أشخاص وجّه للطوارئ أولاً.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'المشكلة في سطر (مثلاً: المصعد واقف بين الدورين)' },
        description: { type: 'string', description: 'تفاصيل إضافية' },
        service: { type: 'string', description: 'نوع الخدمة بالعربي (إصلاح، صيانة، تركيب...)' },
        brand: { type: 'string', description: 'ماركة المصعد إن وُجدت' },
        countryCode: { type: 'string', description: 'الدولة ISO2' },
        city: { type: 'string', description: 'المدينة/المنطقة' },
        urgent: { type: 'boolean', description: 'عاجل' },
        preferredTime: { type: 'string', description: 'الوقت المناسب للزيارة' },
        useChatPhotos: { type: 'boolean', description: 'إرفاق الصور اللي اتبعتت في الشات (افتراضي نعم)' },
      },
      required: ['title'],
    },
  },
  {
    name: 'confirm_technician_request',
    description: 'انشر طلب الفني اللي اتجهّز بـ prepare_technician_request، بعد موافقة العميل الصريحة بس.',
    parameters: { type: 'object', properties: { draftId: { type: 'string', description: 'معرّف المسودة (اختياري: من غيره بتتنشر آخر مسودة في الشات)' } } },
  },
  {
    name: 'get_my_requests',
    description: 'حالة طلباتي: آخر طلبات عروض الأسعار (عدد العروض وأقل سعر) وطلبات الفنيين للعميل ده، مع رابط كل طلب.',
    parameters: { type: 'object', properties: {} },
  },
];

export const MARKET_CHAT_TOOL_NAMES = new Set(MARKET_CHAT_TOOL_DECLARATIONS.map((d) => d.name));

const str = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const s = v.trim().slice(0, max);
  return s || undefined;
};

export interface QuoteLineArg {
  name: string;
  /** The catalogue product (id or slug), when the model has it. */
  itemId?: string;
  quantity: number;
  brand?: string;
  partNumber?: string;
  notes?: string;
}

/** Cleans the model's lines: names required, quantities 1..100000, at most 30. */
export function cleanQuoteLines(raw: unknown): QuoteLineArg[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((l: any) => ({
      name: str(l?.name, 200) ?? '',
      itemId: str(l?.itemId, 200),
      quantity: Math.min(100_000, Math.max(1, Math.floor(Number(l?.quantity) || 1))),
      brand: str(l?.brand, 100),
      partNumber: str(l?.partNumber, 80),
      notes: str(l?.notes, 1000),
    }))
    .filter((l) => l.name.length >= 2)
    .slice(0, 30);
}

/** ISO2 from the model (or the account default), upper-cased; null if not two letters. */
export function cleanCountry(v: unknown, fallback?: string | null): string | null {
  const given = typeof v === 'string' ? v.trim() : '';
  const c = (given || fallback || '').toUpperCase();
  return /^[A-Z]{2}$/.test(c) ? c : null;
}

/** Best category by name: exact, then contains either way (normalized spaces). null when ambiguous/none. */
export function pickByName<T extends { id: string; names: string[] }>(hint: string | undefined, options: T[]): T | null {
  const h = (hint ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!h) return null;
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const exact = options.filter((o) => o.names.some((n) => norm(n) === h));
  if (exact.length === 1) return exact[0];
  const partial = options.filter((o) => o.names.some((n) => norm(n).includes(h) || (h.length >= 3 && h.includes(norm(n)))));
  return partial.length === 1 ? partial[0] : null;
}

/** A draft is usable by this chat, not expired and not posted yet. */
export function draftUsable(d: { chatId: string; expiresAt: Date; postedAt: Date | null } | null, chatId: string, now: Date): 'OK' | 'NOT_FOUND' | 'EXPIRED' | 'POSTED' {
  if (!d || d.chatId !== chatId) return 'NOT_FOUND';
  if (d.postedAt) return 'POSTED';
  if (d.expiresAt <= now) return 'EXPIRED';
  return 'OK';
}

/**
 * Server-side half of «confirm only after explicit consent»: the customer must
 * have written to the chat after the draft was prepared (the summary was shown
 * in the reply to the earlier message). Prepare + confirm in one model turn is
 * refused with NEEDS_CONFIRMATION.
 */
export function confirmAllowed(draftCreatedAt: Date, lastInboundAt: Date | null | undefined): boolean {
  return !!lastInboundAt && lastInboundAt.getTime() > draftCreatedAt.getTime();
}
