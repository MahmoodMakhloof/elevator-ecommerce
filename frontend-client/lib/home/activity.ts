/**
 * Where one entry of «طلباتي» stands (docs/UX_IA.md §1), by the same rules as the app
 * (mobile/apps/customer/src/features/orders/describe.ts):
 *   reply    something waits for the customer: offers to compare, a transfer, a contract or a visit
 *   running  open, nothing to do now
 *   done     finished, cancelled or expired
 * Pure; components/market/useMyActivity.ts loads the lists and adds the words.
 */
import type { JobSummary } from "@/app/technicians/_lib/api";
import type { Contract } from "@/app/technicians/_lib/contracts";
import type { CabinOrder } from "@/lib/cabin/types";
import type { MyTenderRow } from "@/lib/tenders/types";
import type { Order } from "@/lib/types";

export type ActivityKind = "request" | "order" | "job" | "tender" | "cabin" | "contract";
export type ActivityGroup = "reply" | "running" | "done";

export interface ActivityState {
  group: ActivityGroup;
  /** What the customer has to do (group `reply` only). */
  waits: "offers" | "transfer" | "contract" | "visit" | "draft" | null;
  /** Offers to compare; 0 when something else waits. */
  offers: number;
}

const state = (group: ActivityGroup, waits: ActivityState["waits"] = null, offers = 0): ActivityState => ({ group, waits, offers });

const FINISHED = new Set(["DELIVERED", "COMPLETED", "CANCELLED"]);

/** A store or a cabin order: a transfer still owed waits, whatever the status says. */
export function orderState(o: { status?: string | null; depositStatus?: string | null }): ActivityState {
  if (FINISHED.has((o.status ?? "").toUpperCase())) return state("done");
  return o.depositStatus === "PENDING" ? state("reply", "transfer") : state("running");
}

export function jobState(j: Pick<JobSummary, "status" | "offersCount">): ActivityState {
  if (j.status !== "OPEN") return state("done");
  return j.offersCount ? state("reply", "offers", j.offersCount) : state("running");
}

/** Bids stay sealed until the deadline: only a closed tender has offers to compare. */
export function tenderState(t: Pick<MyTenderRow, "status" | "bidsCount">): ActivityState {
  if (t.status === "DRAFT") return state("reply", "draft");
  if (t.status === "PENDING_PAYMENT") return state("reply", "transfer");
  if (t.status === "CLOSED" && t.bidsCount) return state("reply", "offers", t.bidsCount);
  return state(t.status === "OPEN" || t.status === "CLOSED" ? "running" : "done");
}

export function contractState(c: Pick<Contract, "status"> & { can: Pick<Contract["can"], "accept">; summary: Pick<Contract["summary"], "logged"> }): ActivityState {
  if (c.status === "PROPOSED" && c.can.accept) return state("reply", "contract");
  // A visit the company logged waits for the customer's word.
  if (c.status === "ACTIVE" && c.summary.logged) return state("reply", "visit");
  return state(c.status === "PROPOSED" || c.status === "ACTIVE" ? "running" : "done");
}

/** The latest of some dates (ISO), for the order of the merged list. */
export const latest = (...dates: Array<string | null | undefined>): string =>
  dates
    .filter((d): d is string => !!d)
    .sort()
    .pop() ?? "";

export const newestFirst = (a: { at: string }, b: { at: string }): number => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0);

/** The lists behind «الكل», each on its first page. A list that fails is null: the others still show. */
export interface ActivityLists<R> {
  requests: R[] | null;
  orders: Order[] | null;
  jobs: JobSummary[] | null;
  tenders: MyTenderRow[] | null;
  cabins: CabinOrder[] | null;
  contracts: Contract[] | null;
}
