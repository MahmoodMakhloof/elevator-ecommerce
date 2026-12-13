/**
 * Where a stored notification opens on the storefront: the web twin of the
 * apps' push routes (backend/src/notifications/notification-push-route.ts,
 * same metadata keys). Pure, so the inbox and tests share it.
 */

export interface WebNotification {
  type?: string | null;
  metadata?: unknown;
  link?: string | null;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const enc = encodeURIComponent;

export function notificationHref(n: WebNotification): string | null {
  const m = (n.metadata && typeof n.metadata === "object" ? n.metadata : {}) as Record<string, unknown>;
  const type = n.type ?? "";
  if (type === "PRO_VERIFICATION_REVIEWED" || type === "PRO_VERIFICATION_SUBMITTED") return "/profile/verification";
  // «فني فوري»: an instant job offered to / assigned to a technician.
  const providerInstantJobId = str(m.providerInstantJobId);
  if (providerInstantJobId) return `/provider/instant/${enc(providerInstantJobId)}`;
  const providerJobId = str(m.providerJobId);
  if (providerJobId) return `/provider/jobs/${enc(providerJobId)}`;
  if (str(m.providerSubscriptionId)) return "/provider/subscription";
  // Maintenance contracts: the provider side and the customer side («عقودي»).
  const serviceContractId = str(m.serviceContractId);
  if (serviceContractId) {
    return m.contractRole === "provider" ? `/provider/contracts/${enc(serviceContractId)}` : `/technicians/contracts/${enc(serviceContractId)}`;
  }
  const serviceJobId = str(m.serviceJobId);
  const rateOfferId = m.kind === "SERVICE_RATE" ? str(m.offerId) : undefined;
  if (serviceJobId) return `/technicians/jobs/${enc(serviceJobId)}${rateOfferId ? `?rate=${enc(rateOfferId)}` : ""}`;
  const serviceProviderId = str(m.serviceProviderId);
  if (serviceProviderId) return `/technicians/${enc(serviceProviderId)}${m.kind === "SERVICE_RATE" ? "?rate=1" : ""}`;
  if (str(m.usedRevealId)) return "/used/contacts";
  const usedWantedId = str(m.usedWantedId);
  if (usedWantedId) return `/used/wanted/${enc(usedWantedId)}`;
  const usedListingId = str(m.usedListingId);
  if (usedListingId) return `/used/${enc(usedListingId)}`;
  const tenderId = str(m.tenderId);
  if (tenderId) return m.tenderRole === "bidder" ? `/provider/tenders/${enc(tenderId)}` : `/tenders/${enc(tenderId)}`;
  const ticketId = str(m.ticketId);
  if (ticketId) return `/support/${enc(ticketId)}`;
  // Abandoned cabin design reminder: the saved designs list.
  const cabinDesignId = str(m.cabinDesignId);
  if (cabinDesignId) return `/studio/designs?design=${enc(cabinDesignId)}`;
  const cabinOrderId = str(m.cabinOrderId);
  if (cabinOrderId) return `/cabin-orders/${enc(cabinOrderId)}`;
  const returnId = str(m.returnId);
  if (returnId) return `/returns/${enc(returnId)}`;
  const serviceRequestId = str(m.serviceRequestId);
  if (serviceRequestId) return `/service-requests/${enc(serviceRequestId)}`;
  if (str(m.maintenanceSubscriptionId)) return "/maintenance";
  const projectId = str(m.projectId);
  if (projectId) return `/projects/${enc(projectId)}`;
  // Managed-market chat message: open the conversation.
  if (m.kind === "CHAT_MESSAGE" && str(m.threadId)) return `/market/chat/${enc(str(m.threadId)!)}`;
  const partRequestId = str(m.partRequestId) ?? str(m.requestId);
  // «اشتريت؟» (market.deal / market.dealNoReveal, action 'deal'): straight to the deal card.
  if (partRequestId) return `/market/requests/${enc(partRequestId)}${m.action === "deal" ? "#deal" : ""}`;
  // «سحب الرصيد» paid / rejected (kind WALLET_WITHDRAWAL; the stored link is the app path /account/wallet).
  if (m.kind === "WALLET_WITHDRAWAL" || str(m.withdrawalId)) return "/wallet";
  const orderId = str(m.orderId);
  if (orderId) return `/orders/${enc(orderId)}`;
  if (type.startsWith("WALLET") || str(m.walletEntryId) || str(m.transactionId)) return "/wallet";
  // A producer-set storefront path (never an absolute URL: no open redirect).
  const link = str(n.link);
  if (link && link.startsWith("/") && !link.startsWith("//")) return link;
  return null;
}
