/**
 * «مساعد مونترا» account tools: what the signed-in user can do from the chat.
 *
 * One registry (declarations + risk + roles). The model only ever passes
 * arguments; who the user is comes from the JWT (AccountToolsService binds it),
 * so the model can never name another user. Every tool calls the same service
 * method the REST endpoint calls, with the same user id — ownership, state and
 * cap checks are the services' own.
 *
 * Risk levels:
 *  - read     runs at once; returns data + cards.
 *  - write    low-risk and reversible (answer «هل اشتريت؟»): runs at once and
 *             the reply must say what was done.
 *  - confirm  spends money, notifies other people or cannot be undone: the
 *             tool only PREPARES a pending action (server-side, 10 minutes,
 *             bound to this user) and returns a confirm card. Only the user's
 *             tap on «تأكيد» (POST /chat/actions/:id/confirm) executes it.
 *
 * Roles mirror the REST guards: orders/cart/wallet/cabin are CUSTOMER
 * endpoints; the open market and «اطلب فني» accept CUSTOMER, TRADER and
 * CABIN_MANUFACTURER; the trader side of the market is TRADER and
 * CABIN_MANUFACTURER; shop orders of a supplier are TRADER only. ADMIN and
 * FINANCE get no account tools (their scope is the whole platform: never
 * through a chat). Team members acting for a business are not supported in
 * the chat only through the business tools: with X-Business-Id the session
 * acts for that business (as RolesGuard/@MemberAccess would), and each tool
 * needs the member's role to allow its `memberAction` (business-permissions.ts).
 */
import type { ArgSchema } from './tool-schema';
import { can, type BusinessAction } from '../../business/business-permissions';

export type ToolRisk = 'read' | 'write' | 'confirm';
export type AccountRole = 'CUSTOMER' | 'TRADER' | 'CABIN_MANUFACTURER';

export const ACCOUNT_ROLES: readonly AccountRole[] = ['CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER'];

export interface AccountToolDef {
  name: string;
  description: string;
  parameters: ArgSchema & { type: 'object'; properties: Record<string, ArgSchema> };
  risk: ToolRisk;
  roles: readonly AccountRole[];
  /** Business tools: what a delegated team member's role must allow (same action as the REST endpoint). */
  memberAction?: BusinessAction;
}

const SHOPPER: readonly AccountRole[] = ['CUSTOMER'];
const MARKET: readonly AccountRole[] = ['CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER'];
const BUSINESS: readonly AccountRole[] = ['TRADER', 'CABIN_MANUFACTURER'];

const ref = (what: string): ArgSchema => ({ type: 'string', maxLength: 64, description: `${what}: المعرّف (id) أو الرقم المرجعي كما ظهر في نتيجة أداة سابقة` });
const none = { type: 'object' as const, properties: {} };

export const ACCOUNT_TOOLS: AccountToolDef[] = [
  // ── Store orders ────────────────────────────────────────────────────────────
  {
    name: 'get_my_orders',
    description: 'طلبات المتجر الخاصة بالمستخدم (الأحدث أولًا) مع الحالة والإجمالي. استخدمها لسؤال «أين طلبي؟» أو «طلباتي».',
    parameters: { type: 'object', properties: { status: { type: 'string', enum: ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'DELIVERY_FAILED'], description: 'تصفية اختيارية بالحالة' } } },
    risk: 'read',
    roles: SHOPPER,
  },
  {
    name: 'get_order',
    description: 'تفاصيل طلب واحد للمستخدم وتتبعه: الحالة، القطع، الدفع، الشحنات، وهل يمكن إلغاؤه.',
    parameters: { type: 'object', properties: { order: ref('الطلب') }, required: ['order'] },
    risk: 'read',
    roles: SHOPPER,
  },
  {
    name: 'cancel_order',
    description: 'يجهّز إلغاء طلب للمستخدم (مسموح فقط قبل بدء التجهيز). لا يلغي فورًا: يظهر للمستخدم زر تأكيد.',
    parameters: { type: 'object', properties: { order: ref('الطلب') }, required: ['order'] },
    risk: 'confirm',
    roles: SHOPPER,
  },
  {
    name: 'get_my_cart',
    description: 'محتوى سلة المستخدم الحالية بالأسعار الحالية من الخادم.',
    parameters: none,
    risk: 'read',
    roles: SHOPPER,
  },
  {
    name: 'get_my_addresses',
    description: 'عناوين التوصيل المحفوظة للمستخدم (لاختيار عنوان قبل place_order).',
    parameters: none,
    risk: 'read',
    roles: SHOPPER,
  },
  {
    name: 'place_order',
    description:
      'يجهّز طلب شراء من السلة (أو من قطع محددة). يعيد تسعير كل قطعة على الخادم. يحتاج طريقة الدفع FULL (تحويل كامل) أو DEPOSIT (عربون إن كان متاحًا)، وعنوانًا محفوظًا (الافتراضي إن لم يُحدد). لا ينشئ الطلب: يظهر للمستخدم ملخص وزر تأكيد.',
    parameters: {
      type: 'object',
      properties: {
        lines: {
          type: 'array',
          maxItems: 50,
          description: 'اختياري: القطع والكميات. إن لم تُرسل تُستخدم السلة كاملة.',
          items: { type: 'object', properties: { itemId: { type: 'string', maxLength: 64 }, quantity: { type: 'integer', minimum: 1, maximum: 10000 } }, required: ['itemId'] },
        },
        addressId: { type: 'string', maxLength: 64, description: 'معرّف عنوان من get_my_addresses' },
        payment: { type: 'string', enum: ['FULL', 'DEPOSIT'], description: 'اسأل المستخدم إن لم يحدد' },
        useWallet: { type: 'boolean', description: 'استخدام رصيد المحفظة أولًا' },
        notes: { type: 'string', maxLength: 500, description: 'ملاحظة للتوصيل' },
      },
      required: ['payment'],
    },
    risk: 'confirm',
    roles: SHOPPER,
  },
  // ── Open market (part requests and offers) ─────────────────────────────────
  {
    name: 'get_my_requests',
    description: 'طلبات عروض الأسعار التي نشرها المستخدم في السوق المفتوح: الحالة، عدد العروض، أفضل سعر.',
    parameters: { type: 'object', properties: { status: { type: 'string', enum: ['OPEN', 'CLOSED', 'EXPIRED', 'CANCELLED'] } } },
    risk: 'read',
    roles: MARKET,
  },
  {
    name: 'get_request_offers',
    description:
      'عروض التجار على طلب من طلبات المستخدم، مرتبة ومقارنة (الأرخص، الأسرع، الأعلى تقييمًا، الضمان). استخدمها لـ«قارن العروض». أرقام التجار مخفية حتى يطلب المستخدم إظهارها.',
    parameters: { type: 'object', properties: { request: ref('الطلب') }, required: ['request'] },
    risk: 'read',
    roles: MARKET,
  },
  {
    name: 'create_part_request',
    description:
      'يجهّز طلب عرض سعر في السوق المفتوح (يصل إلى التجار المناسبين). سطر لكل قطعة. إن نقصت الدولة أو القسم ترجع needs فاسأل المستخدم. لا ينشر فورًا: يظهر ملخص وزر تأكيد.',
    parameters: {
      type: 'object',
      properties: {
        lines: {
          type: 'array',
          minItems: 1,
          maxItems: 30,
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', maxLength: 200 },
              quantity: { type: 'integer', minimum: 1, maximum: 100000 },
              brand: { type: 'string', maxLength: 100 },
              partNumber: { type: 'string', maxLength: 80 },
              notes: { type: 'string', maxLength: 1000 },
            },
            required: ['name'],
          },
        },
        description: { type: 'string', maxLength: 2000 },
        countryCode: { type: 'string', maxLength: 2, description: 'دولة التسليم ISO2؛ الافتراضي دولة الحساب' },
        city: { type: 'string', maxLength: 100 },
        category: { type: 'string', maxLength: 120, description: 'اسم القسم، أو "unknown"' },
        acceptUsed: { type: 'boolean' },
      },
      required: ['lines'],
    },
    risk: 'confirm',
    roles: MARKET,
  },
  {
    name: 'close_part_request',
    description: 'يجهّز إغلاق طلب مفتوح (found = وجدت ما أحتاج، cancel = إلغاء). يظهر زر تأكيد.',
    parameters: { type: 'object', properties: { request: ref('الطلب'), reason: { type: 'string', enum: ['found', 'cancel'] } }, required: ['request', 'reason'] },
    risk: 'confirm',
    roles: MARKET,
  },
  {
    name: 'reveal_trader_contact',
    description: 'يجهّز إظهار رقم التاجر صاحب عرض على طلب المستخدم (يُسجّل اختيار العرض). يظهر زر تأكيد.',
    parameters: { type: 'object', properties: { offerId: { type: 'string', maxLength: 64, description: 'معرّف العرض من get_request_offers' } }, required: ['offerId'] },
    risk: 'confirm',
    roles: MARKET,
  },
  {
    name: 'answer_did_you_buy',
    description:
      'يسجّل إجابة المستخدم على «هل اشتريت؟» لطلب تواصل فيه مع تاجر: BOUGHT (اشترى، ومن أي تاجر إن تعدد) أو NOT_YET أو BOUGHT_ELSEWHERE أو GAVE_UP، مع المبلغ التقريبي إن ذكره. استخدمها فقط عندما يجيب المستخدم صراحة.',
    parameters: {
      type: 'object',
      properties: {
        request: ref('الطلب'),
        outcome: { type: 'string', enum: ['BOUGHT', 'NOT_YET', 'BOUGHT_ELSEWHERE', 'GAVE_UP'] },
        traderId: { type: 'string', maxLength: 64, description: 'عند BOUGHT: معرّف التاجر من get_request_offers' },
        amount: { type: 'number', minimum: 0, maximum: 1e12 },
      },
      required: ['request', 'outcome'],
    },
    risk: 'write',
    roles: MARKET,
  },
  // ── «اطلب فني» ──────────────────────────────────────────────────────────────
  {
    name: 'get_my_jobs',
    description: 'طلبات الفنيين (اطلب فني) الخاصة بالمستخدم: الحالة وعدد العروض.',
    parameters: none,
    risk: 'read',
    roles: MARKET,
  },
  {
    name: 'get_job_offers',
    description: 'عروض الفنيين والشركات على طلب فني للمستخدم (رسوم الزيارة، التقييم).',
    parameters: { type: 'object', properties: { job: ref('طلب الفني') }, required: ['job'] },
    risk: 'read',
    roles: MARKET,
  },
  {
    name: 'request_technician',
    description:
      'يجهّز طلب فني (تركيب، إصلاح، صيانة...) يصل للفنيين والشركات. إن نقص نوع الخدمة أو الدولة ترجع needs فاسأل المستخدم. في حالة احتجاز أشخاص وجّه للطوارئ أولًا. يظهر ملخص وزر تأكيد.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', maxLength: 200, description: 'المشكلة في سطر' },
        description: { type: 'string', maxLength: 4000 },
        service: { type: 'string', maxLength: 120, description: 'نوع الخدمة' },
        brand: { type: 'string', maxLength: 100 },
        countryCode: { type: 'string', maxLength: 2 },
        city: { type: 'string', maxLength: 100 },
        urgent: { type: 'boolean' },
        preferredTime: { type: 'string', maxLength: 200 },
      },
      required: ['title'],
    },
    risk: 'confirm',
    roles: MARKET,
  },
  {
    name: 'cancel_job',
    description: 'يجهّز إلغاء طلب فني مفتوح للمستخدم. يظهر زر تأكيد.',
    parameters: { type: 'object', properties: { job: ref('طلب الفني') }, required: ['job'] },
    risk: 'confirm',
    roles: MARKET,
  },
  {
    name: 'reveal_job_contact',
    description: 'يجهّز إظهار رقم الفني أو الشركة صاحبة عرض على طلب فني للمستخدم. يظهر زر تأكيد.',
    parameters: { type: 'object', properties: { offerId: { type: 'string', maxLength: 64, description: 'معرّف العرض من get_job_offers' } }, required: ['offerId'] },
    risk: 'confirm',
    roles: MARKET,
  },
  // ── Used market, tenders, profile ───────────────────────────────────────────
  {
    name: 'get_my_used_listings',
    description: 'إعلانات المستخدم في سوق المستعمل وحالتها.',
    parameters: none,
    risk: 'read',
    roles: MARKET,
  },
  {
    name: 'create_used_listing',
    description:
      'يجهّز إعلان بيع في سوق المستعمل (قطعة أو معدة مستعملة أو فائض). يحتاج عنوانًا ووصفًا وسعرًا وقسمًا وصورة واحدة على الأقل مرفوعة في المحادثة. إن نقص شيء ترجع needs فاسأل المستخدم. لا تخترع سعرًا أو حالة. يظهر ملخص وزر تأكيد.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', maxLength: 150, minLength: 3 },
        description: { type: 'string', maxLength: 4000, minLength: 3 },
        price: { type: 'number', minimum: 0.001, maximum: 1e11, description: 'بعملة الدولة' },
        negotiable: { type: 'boolean', description: 'السعر قابل للتفاوض' },
        category: { type: 'string', maxLength: 120, description: 'اسم قسم سوق المستعمل' },
        brand: { type: 'string', maxLength: 80 },
        model: { type: 'string', maxLength: 80 },
        quantity: { type: 'integer', minimum: 1, maximum: 100000 },
        countryCode: { type: 'string', maxLength: 2 },
        city: { type: 'string', maxLength: 100 },
      },
      required: ['title', 'description', 'price'],
    },
    risk: 'confirm',
    roles: MARKET,
  },
  {
    name: 'mark_used_listing',
    description: 'يجهّز تغيير حالة إعلان مستعمل للمستخدم: SOLD (اتباع) أو REMOVE (حذف الإعلان). يظهر زر تأكيد.',
    parameters: { type: 'object', properties: { listing: ref('الإعلان'), action: { type: 'string', enum: ['SOLD', 'REMOVE'] } }, required: ['listing', 'action'] },
    risk: 'confirm',
    roles: MARKET,
  },
  {
    name: 'get_my_tenders',
    description: 'مناقصات المستخدم وطلبات أسعار الكبائن وحالتها وعدد العروض.',
    parameters: none,
    risk: 'read',
    roles: MARKET,
  },
  {
    name: 'save_my_address',
    description: 'يحفظ عنوان توصيل للمستخدم (في مصر) ليُستخدم في place_order. استخدمها فقط بعد أن يكتب المستخدم العنوان بنفسه، واذكر في ردك ما حُفظ.',
    parameters: {
      type: 'object',
      properties: {
        governorate: { type: 'string', maxLength: 100, minLength: 2 },
        city: { type: 'string', maxLength: 100, minLength: 1 },
        street: { type: 'string', maxLength: 500, minLength: 3, description: 'الشارع ورقم المبنى والدور' },
        label: { type: 'string', maxLength: 80, description: 'اسم للعنوان، مثل: المخزن' },
        phone: { type: 'string', maxLength: 30, description: 'رقم المستلم إن كان مختلفًا' },
      },
      required: ['governorate', 'city', 'street'],
    },
    risk: 'write',
    roles: SHOPPER,
  },
  {
    name: 'update_my_name',
    description: 'يحدّث اسم المستخدم في حسابه عندما يذكره بنفسه، واذكر في ردك أنه تم.',
    parameters: { type: 'object', properties: { name: { type: 'string', maxLength: 120, minLength: 2 } }, required: ['name'] },
    risk: 'write',
    roles: MARKET,
  },
  // ── Cabins, support, wallet, rewards ────────────────────────────────────────
  {
    name: 'get_my_cabin_orders',
    description: 'طلبات الكبائن الخاصة بالمستخدم وحالتها.',
    parameters: none,
    risk: 'read',
    roles: SHOPPER,
  },
  {
    name: 'get_my_tickets',
    description: 'تذاكر الدعم الخاصة بالمستخدم وحالتها.',
    parameters: none,
    risk: 'read',
    roles: MARKET,
  },
  {
    name: 'open_support_ticket',
    description: 'يجهّز تذكرة دعم لفريق مونترا بعنوان ورسالة يكتبهما المستخدم (مثلًا مشكلة في طلب). يظهر زر تأكيد.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', maxLength: 150 },
        message: { type: 'string', maxLength: 2000 },
        category: { type: 'string', enum: ['Order Issue', 'Payment Problem', 'Product Quality', 'Shipping Delay', 'Account Issue', 'Technical Support', 'Quote Request', 'Other'] },
      },
      required: ['title', 'message'],
    },
    risk: 'confirm',
    roles: MARKET,
  },
  {
    name: 'get_my_wallet',
    description: 'رصيد محفظة المستخدم.',
    parameters: none,
    risk: 'read',
    roles: SHOPPER,
  },
  {
    name: 'get_my_rewards',
    description: 'مستوى مكافآت المستخدم (برونزي/فضي/ذهبي) ونسبة الخصم وما يلزم للمستوى التالي.',
    parameters: none,
    risk: 'read',
    roles: MARKET,
  },
  // ── Business (trader / factory) ─────────────────────────────────────────────
  {
    name: 'get_business_inbox',
    description: 'طلبات عروض الأسعار الواردة لنشاط المستخدم التجاري (new = جديدة، offered = أرسلت عليها عرضًا، closed، history) مع ملخص.',
    parameters: { type: 'object', properties: { tab: { type: 'string', enum: ['new', 'offered', 'closed', 'history'] } } },
    risk: 'read',
    roles: BUSINESS,
    memberAction: 'inbox.read',
  },
  {
    name: 'get_business_request',
    description: 'تفاصيل طلب وارد واحد (السطور والكميات والدولة) وعرضي الحالي إن وُجد، لتلخيصه أو صياغة عرض.',
    parameters: { type: 'object', properties: { request: ref('الطلب') }, required: ['request'] },
    risk: 'read',
    roles: BUSINESS,
    memberAction: 'inbox.read',
  },
  {
    name: 'send_offer',
    description:
      'يجهّز عرض سعر من التاجر على طلب وارد: لطلب بقطعة واحدة أرسل price (ويمكن options لعدة أسعار)، ولطلب متعدد السطور أرسل lines بسعر الوحدة لكل سطر. لا يُرسل فورًا: يظهر ملخص وزر تأكيد. لا تخترع سعرًا: خذه من التاجر.',
    parameters: {
      type: 'object',
      properties: {
        request: ref('الطلب'),
        price: { type: 'number', minimum: 0.001, maximum: 1e11 },
        options: { type: 'array', maxItems: 5, items: { type: 'object', properties: { label: { type: 'string', maxLength: 80 }, price: { type: 'number', minimum: 0.001, maximum: 1e11 } }, required: ['price'] } },
        lines: { type: 'array', maxItems: 30, items: { type: 'object', properties: { line: { type: 'integer', minimum: 1, maximum: 30 }, unitPrice: { type: 'number', minimum: 0.001, maximum: 1e11 } }, required: ['line', 'unitPrice'] } },
        note: { type: 'string', maxLength: 2000 },
        deliveryDays: { type: 'integer', minimum: 0, maximum: 365 },
        warrantyMonths: { type: 'integer', minimum: 0, maximum: 120 },
        origin: { type: 'string', maxLength: 100 },
      },
      required: ['request'],
    },
    risk: 'confirm',
    roles: BUSINESS,
    memberAction: 'requests.respond',
  },
  {
    name: 'get_business_orders',
    description: 'طلبات المتجر التي يورّد التاجر جزءًا منها وحالتها.',
    parameters: none,
    risk: 'read',
    roles: ['TRADER'],
    memberAction: 'requests.respond',
  },
  {
    name: 'get_factory_cabin_orders',
    description: 'طلبات الكبائن الواردة للمصنع وحالتها (للتجهيز والمتابعة). يمكن التصفية بالحالة.',
    parameters: { type: 'object', properties: { status: { type: 'string', enum: ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'] } } },
    risk: 'read',
    roles: ['CABIN_MANUFACTURER'],
    memberAction: 'requests.respond',
  },
];

export const ACCOUNT_TOOL_BY_NAME = new Map(ACCOUNT_TOOLS.map((t) => [t.name, t]));

export function isAccountRole(role: unknown): role is AccountRole {
  return typeof role === 'string' && (ACCOUNT_ROLES as readonly string[]).includes(role);
}

/** The tools a role may use (empty for ADMIN, FINANCE, unknown roles and guests). */
export function toolsForRole(role: unknown): AccountToolDef[] {
  if (!isAccountRole(role)) return [];
  return ACCOUNT_TOOLS.filter((t) => t.roles.includes(role));
}

/**
 * A delegated team member acting for a business: only business tools of the
 * owner's account role, and only those the member's role may perform.
 * Default-deny: a tool without `memberAction` is never offered to a member.
 */
export function toolsForMember(ownerRole: unknown, memberRole: unknown): AccountToolDef[] {
  if (!isAccountRole(ownerRole)) return [];
  return ACCOUNT_TOOLS.filter((t) => t.roles.includes(ownerRole) && !!t.memberAction && can(String(memberRole ?? ''), t.memberAction));
}

/** Whether a tool may run for this caller (owner/customer, or member via the permission matrix). */
export function toolAllowed(def: AccountToolDef, role: unknown, memberRole?: string | null): boolean {
  if (!isAccountRole(role) || !def.roles.includes(role)) return false;
  if (memberRole === undefined || memberRole === null) return true;
  return !!def.memberAction && can(memberRole, def.memberAction);
}

const toDeclarations = (defs: AccountToolDef[]) => defs.map(({ name, description, parameters }) => ({ name, description, parameters: parameters as any }));

/** The OpenAI `tools` declaration for a role (risk/roles stay server-side). */
export function declarationsForRole(role: unknown) {
  return toDeclarations(toolsForRole(role));
}

export function declarationsForMember(ownerRole: unknown, memberRole: unknown) {
  return toDeclarations(toolsForMember(ownerRole, memberRole));
}

/** Confirm-required tool names, for the prompt and the audit. */
export const CONFIRM_TOOLS = ACCOUNT_TOOLS.filter((t) => t.risk === 'confirm').map((t) => t.name);
