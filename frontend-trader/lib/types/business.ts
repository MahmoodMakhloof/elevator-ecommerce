/** Business account: shapes of GET /business/inbox and /business/team (backend/src/business). */

export type InboxKind = "PART_ORDER" | "PART_REQUEST" | "CABIN_ORDER" | "TENDER";
export type InboxBucket = "NEW" | "ACTIVE" | "DONE" | "CLOSED";

export const INBOX_KINDS: readonly InboxKind[] = ["PART_ORDER", "PART_REQUEST", "CABIN_ORDER", "TENDER"];
export const INBOX_BUCKETS: readonly InboxBucket[] = ["NEW", "ACTIVE", "DONE", "CLOSED"];

export interface InboxItem {
  id: string;
  kind: InboxKind;
  sourceId: string;
  reference: string | null;
  title: string;
  /** The source's own status; the tone/label comes from `bucket`. */
  status: string;
  bucket: InboxBucket;
  createdAt: string;
  deadline: string | null;
  /** Portal-relative detail path. */
  link: string;
  /** Store orders: the first line and how many lines there are (absent on an older API). */
  preview?: { name: string; nameAr: string | null; image: string | null; quantity: number; lines: number } | null;
}

export interface BusinessInboxPage {
  items: InboxItem[];
  total: number;
  page: number;
  limit: number;
}

/** GET /business/home. `filters` = open work (NEW + ACTIVE); null = no such capability. */
export interface BusinessHome {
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

export type TeamRole = "SALES" | "ACCOUNTS";
export type MemberRole = "OWNER" | TeamRole;
export type MemberStatus = "INVITED" | "ACTIVE" | "REMOVED";

export interface BusinessMember {
  id: string;
  role: MemberRole;
  status: MemberStatus;
  name: string | null;
  phone: string | null;
  invitedAt: string;
  joinedAt: string | null;
  removedAt: string | null;
}

/** GET /business/me: the business, my role in it and what it receives. */
export interface BusinessMe {
  business: { id: string; companyName: string; logo: string | null; isSupplier: boolean; isCabinManufacturer: boolean } | null;
  role: MemberRole;
  via: "OWNER" | "MEMBER";
  capabilities: { supplier: boolean; cabinManufacturer: boolean };
}

/**
 * A business the signed-in account may act for as a delegated team member
 * (POST /auth/otp/verify with audience=business → `memberships`, or
 * GET /business-invitations/access). Most recently joined first.
 */
export interface MemberBusiness {
  id: string;
  companyName: string;
  logo: string | null;
  role: MemberRole;
  via: "OWNER" | "MEMBER";
  capabilities: { supplier: boolean; cabinManufacturer: boolean };
}

/** One row of GET /business/team/activity (owner only): a write a team member made for the business. */
export interface TeamActivityItem {
  id: string;
  member: { userId: string; name: string | null; phone: string | null; role: MemberRole | null; status: MemberStatus | null };
  /** Stable key translated by t.business.team.activity.kinds (unknown keys fall back to "other"). */
  kind: string;
  /** Matrix action the endpoint required, e.g. requests.respond. */
  action: string;
  method: string;
  path: string;
  entityId: string | null;
  createdAt: string;
}

export interface TeamActivityPage {
  items: TeamActivityItem[];
  total: number;
  page: number;
  limit: number;
}
