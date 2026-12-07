/**
 * Which team members of a business see a business notification (in-app and
 * push). Pure: no Nest/Prisma imports.
 *
 *   work  — requests, offers, orders, returns, cabin offers, catalog review → OWNER + SALES
 *   money — invoices, dues, payments, statements, payouts                  → OWNER + ACCOUNTS
 *   owner — account standing, verification, plan, everything unclassified → OWNER only
 *
 * A producer may force the class with `metadata.audience` ('work' | 'money' | 'owner');
 * otherwise the type, metadata keys and the portal link decide. Unknown means owner
 * only (default-deny for delegated roles).
 */

export type NoticeAudience = 'work' | 'money' | 'owner';

export interface ClassifiableNotice {
  type?: string | null;
  link?: string | null;
  metadata?: unknown;
}

const WORK_TYPES = new Set([
  'ORDER_CREATED',
  'ORDER_STATUS_CHANGED',
  'ORDER_CANCELLED',
  'RETURN_REQUESTED',
  'RETURN_STATUS_UPDATED',
  'PART_REQUEST_NEW',
  'PART_OFFER_RECEIVED',
  'QUOTE_REQUEST_SUBMITTED',
  'QUOTE_REQUEST_ANSWERED',
  'ITEM_REQUEST_REVIEWED',
  'LISTING_PRICE_FLAGGED',
  'PRODUCT_LOW_STOCK',
]);
const MONEY_TYPES = new Set(['PAYMENT_RECEIVED']);

const MONEY_LINK = /^\/dashboard\/(balance|finance|invoices|commissions|dues|statements?|payouts?|wallet)(\/|$)/;
const WORK_LINK = /^\/dashboard\/(market|orders|sub-orders|returns|cabin-orders|listings|item-requests|tenders|inbox|quote-requests)(\/|$)/;
const MONEY_KEYS = ['invoiceId', 'commissionPaymentId', 'commissionRecordId', 'duesId', 'payoutId', 'transactionId', 'marketSubscriptionId'];
const WORK_KEYS = ['partRequestId', 'subOrderId', 'returnId', 'cabinOrderId', 'itemRequestId', 'tenderId', 'listingId', 'quoteRequestId'];

function meta(n: ClassifiableNotice): Record<string, unknown> {
  const m = n.metadata;
  return m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, unknown>) : {};
}

export function noticeAudience(n: ClassifiableNotice): NoticeAudience {
  const m = meta(n);
  if (m.audience === 'work' || m.audience === 'money' || m.audience === 'owner') return m.audience;
  const path = typeof n.link === 'string' ? n.link.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0] : '';
  if (MONEY_TYPES.has(String(n.type ?? '')) || MONEY_LINK.test(path) || MONEY_KEYS.some((k) => m[k] != null)) return 'money';
  if (WORK_TYPES.has(String(n.type ?? '')) || WORK_LINK.test(path) || WORK_KEYS.some((k) => m[k] != null)) return 'work';
  return 'owner';
}

const ROLES_FOR: Record<NoticeAudience, readonly string[]> = {
  work: ['OWNER', 'SALES'],
  money: ['OWNER', 'ACCOUNTS'],
  owner: ['OWNER'],
};

/** True when a member with `role` should see / be pushed this notice. */
export function roleSeesNotice(role: string | null | undefined, n: ClassifiableNotice): boolean {
  return !!role && ROLES_FOR[noticeAudience(n)].includes(role);
}

/** Delegated roles (besides the owner) a notice fans out to. */
export function delegatedRolesFor(n: ClassifiableNotice): string[] {
  return ROLES_FOR[noticeAudience(n)].filter((r) => r !== 'OWNER');
}
