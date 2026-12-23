/**
 * Business account: unified inbox and team (backend/src/business, docs/BUSINESS_ACCOUNT.md).
 * Exported from @montra/core as `businessApi`.
 *
 * Every call acts for the signed-in account's own business (the owner path).
 * A delegated member names the business with `businessId` (sent as X-Business-Id).
 */
import { http } from './http';
import type { IsoDate, Paged } from './types';

export type InboxKind = 'PART_ORDER' | 'PART_REQUEST' | 'CABIN_ORDER' | 'TENDER';
export type InboxBucket = 'NEW' | 'ACTIVE' | 'DONE' | 'CLOSED';
export const INBOX_KINDS: readonly InboxKind[] = ['PART_ORDER', 'PART_REQUEST', 'CABIN_ORDER', 'TENDER'];
export const INBOX_BUCKETS: readonly InboxBucket[] = ['NEW', 'ACTIVE', 'DONE', 'CLOSED'];

export interface InboxItem {
  /** `${kind}:${sourceId}` */
  id: string;
  kind: InboxKind;
  /** Sub-order, part request, cabin order or tender id (what the detail screen needs). */
  sourceId: string;
  reference: string | null;
  title: string;
  status: string;
  bucket: InboxBucket;
  createdAt: IsoDate;
  deadline: IsoDate | null;
  /** Portal path; the app maps `kind` + `sourceId` to its own screens instead. */
  link: string;
  /** Store orders: the first line and how many lines there are (absent on an older API). */
  preview?: { name: string; nameAr: string | null; image: string | null; quantity: number; lines: number } | null;
}

export type MemberRole = 'OWNER' | 'SALES' | 'ACCOUNTS';
export type TeamRole = 'SALES' | 'ACCOUNTS';
export type MemberStatus = 'INVITED' | 'ACTIVE' | 'REMOVED';

export interface BusinessMember {
  id: string;
  role: MemberRole;
  status: MemberStatus;
  name: string | null;
  phone: string | null;
  invitedAt: IsoDate;
  joinedAt: IsoDate | null;
  removedAt: IsoDate | null;
}

export interface BusinessMe {
  business: { id: string; companyName: string; logo: string | null; isSupplier: boolean; isCabinManufacturer: boolean } | null;
  role: MemberRole;
  via: 'OWNER' | 'MEMBER';
  capabilities: { supplier: boolean; cabinManufacturer: boolean };
}

/**
 * A business the signed-in account may act for (business sign-in `memberships`,
 * GET /business-invitations/access). A team member's account stays CUSTOMER.
 */
export interface MemberBusiness {
  id: string;
  companyName: string;
  logo: string | null;
  role: MemberRole;
  via: 'OWNER' | 'MEMBER';
  capabilities: { supplier: boolean; cabinManufacturer: boolean };
}

/** Businesses I may act for as a delegated team member (SALES / ACCOUNTS), most recent first. */
export async function access(signal?: AbortSignal): Promise<MemberBusiness[]> {
  const res = await http.get<{ memberships?: MemberBusiness[] }>('/business-invitations/access', undefined, { signal });
  return Array.isArray(res?.memberships) ? res.memberships : [];
}

const biz = (businessId?: string) => (businessId ? { 'X-Business-Id': businessId } : undefined);

export function me(businessId?: string, signal?: AbortSignal): Promise<BusinessMe> {
  return http.get('/business/me', undefined, { signal, headers: biz(businessId) });
}

export function inbox(
  query: { page: number; limit: number; status?: InboxBucket; kind?: InboxKind },
  businessId?: string,
  signal?: AbortSignal,
): Promise<Paged<InboxItem>> {
  return http.get('/business/inbox', query, { signal, headers: biz(businessId) });
}

export function inboxCounts(businessId?: string, signal?: AbortSignal): Promise<Record<InboxBucket | 'all', number>> {
  return http.get('/business/inbox/counts', undefined, { signal, headers: biz(businessId) });
}

export function team(businessId?: string, signal?: AbortSignal): Promise<BusinessMember[]> {
  return http.get('/business/team', undefined, { signal, headers: biz(businessId) });
}

/** One row of GET /business/team/activity (owner only): a write a team member made for the business. */
export interface TeamActivityItem {
  id: string;
  member: { userId: string; name: string | null; phone: string | null; role: MemberRole | null; status: MemberStatus | null };
  /** Stable key, e.g. `offer.send` (backend business/member-action-audit.ts); unknown keys read as `other`. */
  kind: string;
  /** Matrix action the endpoint required, e.g. requests.respond. */
  action: string;
  method: string;
  path: string;
  entityId: string | null;
  createdAt: IsoDate;
}

/** GET /business/team/activity?page&limit (owner only, newest first). */
export function teamActivity(query: { page: number; limit?: number }, signal?: AbortSignal): Promise<Paged<TeamActivityItem>> {
  return http.get('/business/team/activity', { page: query.page, limit: query.limit ?? 20 }, { signal });
}

export function invite(input: { phone: string; role: TeamRole }, businessId?: string): Promise<BusinessMember> {
  return http.post('/business/team/invite', input, { headers: biz(businessId) });
}

export function changeRole(memberId: string, role: TeamRole, businessId?: string): Promise<BusinessMember> {
  return http.patch(`/business/team/${encodeURIComponent(memberId)}`, { role }, { headers: biz(businessId) });
}

export function removeMember(memberId: string, businessId?: string): Promise<BusinessMember> {
  return http.delete(`/business/team/${encodeURIComponent(memberId)}`, { headers: biz(businessId) });
}

/** GET /business/home (docs/API_V2.md §5): inbox chip counts and the kind × status matrix (same numbers as /business/inbox). */
export interface BusinessHome {
  /** Open work (NEW + ACTIVE); null = no such capability (hide the chip). */
  filters: {
    all: number;
    awaitingPrice: number | null;
    partRequests: number | null;
    storeOrders: number | null;
    tenders: number | null;
    cabinOrders: number | null;
  };
  byKind: Partial<Record<InboxKind, Partial<Record<InboxBucket, number>>>>;
}

export function home(businessId?: string, signal?: AbortSignal): Promise<BusinessHome> {
  return http.get('/business/home', undefined, { signal, headers: biz(businessId) });
}
