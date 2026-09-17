/**
 * Order history ("what happened, who did it, why") and journey map ("the path
 * each part actually took"), built from what the system already records:
 * activity logs, sub-order rows and assignment history.
 *
 * Pure: the caller loads the rows, this only interprets them, so the rules for
 * reading an order's past live in one tested place.
 */

export type TimelineActorKind = "ADMIN" | "CUSTOMER" | "TRADER" | "SYSTEM";

export type TimelineEventKind =
  | "ORDER_PLACED"
  | "DEPOSIT_REQUIRED"
  | "PAYMENT_RECEIPT_SUBMITTED"
  | "PAYMENT_RECEIPT_REJECTED"
  | "DEPOSIT_CONFIRMED"
  | "DEPOSIT_WAIVED"
  | "ORDER_STATUS"
  | "SUB_ORDER_CREATED"
  | "SUB_ORDER_ASSIGNED"
  | "SUB_ORDER_UNASSIGNED"
  | "SUB_ORDER_REASSIGNED"
  | "SUB_ORDER_REJECTED"
  | "SUB_ORDER_STATUS";

export interface TimelineEvent {
  at: Date;
  kind: TimelineEventKind;
  subOrderId?: string;
  fromStatus?: string;
  toStatus?: string;
  actor: { kind: TimelineActorKind; name?: string };
  traderName?: string;
  fromTraderName?: string;
  toTraderName?: string;
  reason?: string;
  details?: Record<string, unknown>;
}

export interface JourneyStep {
  status: string;
  at: Date;
  traderName?: string;
}

export interface OrderTimeline {
  events: TimelineEvent[];
  journeys: {
    order: string[];
    subOrders: Array<{
      subOrderId: string;
      status: string;
      traderName?: string;
      path: JourneyStep[];
    }>;
  };
}

export interface TimelineInput {
  order: {
    id: string;
    status: string;
    createdAt: Date;
    customerName?: string | null;
  };
  subOrders: Array<{
    id: string;
    status: string;
    createdAt: Date;
    traderName?: string | null;
  }>;
  logs: Array<{
    createdAt: Date;
    entityType: string;
    entityId: string | null;
    action: string;
    metadata: any;
    userName?: string | null;
    userRole?: string | null;
    traderId?: string | null;
    traderName?: string | null;
  }>;
  assignments: Array<{
    subOrderId: string;
    assignedAt: Date;
    traderName?: string | null;
  }>;
  /** Trader names by TraderProfile id, for ids that only appear in metadata. */
  traderNames: Record<string, string>;
}

const SUB_ORDER_ENTITIES = new Set(["subOrder", "sub_order"]);

/** An assignment logged within this window of a reassignment is that same move. */
const REASSIGN_PAIRING_MS = 60_000;

const ORDER_ACTIONS: Record<string, TimelineEventKind> = {
  deposit_required: "DEPOSIT_REQUIRED",
  payment_receipt_submitted: "PAYMENT_RECEIPT_SUBMITTED",
  payment_receipt_rejected: "PAYMENT_RECEIPT_REJECTED",
  deposit_confirmed: "DEPOSIT_CONFIRMED",
  deposit_waived: "DEPOSIT_WAIVED",
  status_changed: "ORDER_STATUS",
};

const SUB_ORDER_ACTIONS: Record<string, TimelineEventKind> = {
  assigned: "SUB_ORDER_ASSIGNED",
  unassigned: "SUB_ORDER_UNASSIGNED",
  reassigned: "SUB_ORDER_REASSIGNED",
  rejected: "SUB_ORDER_REJECTED",
  status_changed: "SUB_ORDER_STATUS",
};

function roleToActor(role?: string | null): TimelineActorKind | null {
  if (!role) return null;
  if (role === "ADMIN" || role === "FINANCE") return "ADMIN";
  if (role === "CUSTOMER") return "CUSTOMER";
  return "TRADER";
}

export function buildOrderTimeline(input: TimelineInput): OrderTimeline {
  const name = (traderId?: string | null) =>
    (traderId && input.traderNames[traderId]) || undefined;

  const events: TimelineEvent[] = [
    {
      at: input.order.createdAt,
      kind: "ORDER_PLACED",
      actor: { kind: "CUSTOMER", name: input.order.customerName ?? undefined },
    },
  ];

  for (const sub of input.subOrders) {
    events.push({
      at: sub.createdAt,
      kind: "SUB_ORDER_CREATED",
      subOrderId: sub.id,
      actor: { kind: "SYSTEM" },
    });
  }

  for (const log of input.logs) {
    const meta = log.metadata ?? {};
    const userActor = roleToActor(log.userRole);

    if (log.entityType === "order") {
      const kind = ORDER_ACTIONS[log.action];
      if (!kind) continue;
      events.push({
        at: log.createdAt,
        kind,
        fromStatus: meta.oldStatus,
        toStatus: meta.newStatus,
        actor: userActor ? { kind: userActor, name: log.userName ?? undefined } : { kind: "SYSTEM" },
        reason: meta.reason,
        details: kind === "ORDER_STATUS" ? undefined : meta,
      });
      continue;
    }

    if (!SUB_ORDER_ENTITIES.has(log.entityType) || !log.entityId) continue;
    const kind = SUB_ORDER_ACTIONS[log.action];
    if (!kind) continue;

    // For assignment moves the logged trader is the subject, not the actor.
    const isAssignmentMove =
      kind === "SUB_ORDER_ASSIGNED" || kind === "SUB_ORDER_UNASSIGNED" || kind === "SUB_ORDER_REASSIGNED";
    const actor = userActor
      ? { kind: userActor, name: log.userName ?? undefined }
      : !isAssignmentMove && log.traderId
        ? { kind: "TRADER" as const, name: log.traderName ?? name(log.traderId) }
        : { kind: "SYSTEM" as const };

    events.push({
      at: log.createdAt,
      kind,
      subOrderId: log.entityId,
      fromStatus: meta.oldStatus,
      toStatus: meta.newStatus,
      actor,
      traderName:
        kind === "SUB_ORDER_ASSIGNED"
          ? log.traderName ?? name(meta.traderId ?? log.traderId)
          : log.traderName ?? name(log.traderId) ?? name(meta.fromTraderId),
      fromTraderName: kind === "SUB_ORDER_REASSIGNED" ? name(meta.fromTraderId) : undefined,
      toTraderName: kind === "SUB_ORDER_REASSIGNED" ? name(meta.toTraderId) : undefined,
      reason: meta.reason,
      details: meta.mode ? { mode: meta.mode } : undefined,
    });
  }

  // A reassignment also logs the plain assignment to the new trader; show the
  // move once, as the reassignment.
  const reassignments = events.filter((e) => e.kind === "SUB_ORDER_REASSIGNED");
  const deduped = events.filter(
    (e) =>
      e.kind !== "SUB_ORDER_ASSIGNED" ||
      !reassignments.some(
        (r) =>
          r.subOrderId === e.subOrderId &&
          r.toTraderName === e.traderName &&
          Math.abs(r.at.getTime() - e.at.getTime()) <= REASSIGN_PAIRING_MS
      )
  );

  // Orders from before assignments were logged: fall back to the assignment table.
  for (const sub of input.subOrders) {
    const hasAssignment = deduped.some(
      (e) =>
        e.subOrderId === sub.id &&
        (e.kind === "SUB_ORDER_ASSIGNED" || e.kind === "SUB_ORDER_REASSIGNED")
    );
    if (hasAssignment) continue;
    for (const row of input.assignments.filter((a) => a.subOrderId === sub.id)) {
      deduped.push({
        at: row.assignedAt,
        kind: "SUB_ORDER_ASSIGNED",
        subOrderId: sub.id,
        actor: { kind: "SYSTEM" },
        traderName: row.traderName ?? undefined,
      });
    }
  }

  deduped.sort((a, b) => a.at.getTime() - b.at.getTime());

  return {
    events: deduped,
    journeys: {
      order: buildOrderJourney(input.order.status, deduped),
      subOrders: input.subOrders.map((sub) => ({
        subOrderId: sub.id,
        status: sub.status,
        traderName: sub.traderName ?? undefined,
        path: buildSubOrderJourney(sub, deduped),
      })),
    },
  };
}

function withoutRepeats(statuses: string[]): string[] {
  return statuses.filter((s, i) => i === 0 || s !== statuses[i - 1]);
}

function buildOrderJourney(currentStatus: string, events: TimelineEvent[]): string[] {
  const changes = events.filter((e) => e.kind === "ORDER_STATUS" && e.toStatus);
  if (changes.length === 0) return [currentStatus];
  return withoutRepeats([
    changes[0].fromStatus ?? currentStatus,
    ...changes.map((e) => e.toStatus as string),
  ]);
}

function buildSubOrderJourney(
  sub: { id: string; createdAt: Date },
  events: TimelineEvent[]
): JourneyStep[] {
  const path: JourneyStep[] = [{ status: "CONFIRMED", at: sub.createdAt }];
  let trader: string | undefined;

  for (const e of events) {
    if (e.subOrderId !== sub.id) continue;
    switch (e.kind) {
      case "SUB_ORDER_ASSIGNED":
        trader = e.traderName;
        path.push({ status: "ASSIGNED", at: e.at, traderName: trader });
        break;
      case "SUB_ORDER_REASSIGNED":
        trader = e.toTraderName;
        path.push({ status: "ASSIGNED", at: e.at, traderName: trader });
        break;
      case "SUB_ORDER_UNASSIGNED":
        trader = undefined;
        path.push({ status: "CONFIRMED", at: e.at });
        break;
      case "SUB_ORDER_REJECTED":
        path.push({ status: "REJECTED", at: e.at, traderName: e.traderName ?? trader });
        trader = undefined;
        break;
      case "SUB_ORDER_STATUS":
        if (e.toStatus) path.push({ status: e.toStatus, at: e.at, traderName: trader });
        break;
    }
  }
  return path;
}
