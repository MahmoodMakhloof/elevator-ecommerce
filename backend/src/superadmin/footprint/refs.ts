/**
 * Columns that name an account, or something an account owned, WITHOUT a
 * foreign key.
 *
 * MySQL removes a user's requests, offers and jobs by itself (onDelete:
 * Cascade). It knows nothing about the tables below, so a permanent delete
 * used to leave them behind: the tenders, the used listings, the confirmed
 * deals and the usage events of a deleted account were still counted in the
 * admin statistics (owner, 2026-12-24).
 *
 * One list serves both sides: the permanent delete (what goes with an account)
 * and the clean-up of what older deletes left (rows whose owner is gone).
 * refs.spec.ts reads schema.prisma and fails when a new column of this kind is
 * in none of the three lists.
 *
 * Keys are Prisma model names. Pure module: no Nest, no database.
 */

/** Not models: a phone number, matched in the forms we store it in, and the chat id of a WhatsApp conversation. */
export const PHONE = 'phone';
export const CHAT = 'chat';

type Columns = Readonly<Record<string, string>>;

/** The row is the account's own: it goes with the account. */
export const DELETE_WITH: Readonly<Record<string, Columns>> = {
  // tenders
  Tender: { customerId: 'User' },
  TenderParticipant: { userId: 'User' },
  TenderPayment: { payerId: 'User' },
  TenderReview: { customerId: 'User', bidderUserId: 'User' },
  TenderCustomerReview: { customerId: 'User', bidderUserId: 'User' },
  TenderFile: { uploaderId: 'User' },
  // services
  ServiceContract: { customerId: 'User' },
  ServiceDeal: { userId: 'User' },
  ServiceReport: { reporterUserId: 'User', targetUserId: 'User', providerId: 'ServiceProviderProfile' },
  // open market
  MarketDeal: { userId: 'User' },
  DealConfirmReward: { userId: 'User', dealId: 'MarketDeal' },
  MarketReport: { reporterUserId: 'User', targetUserId: 'User', traderId: 'TraderProfile' },
  MarketMaskAttempt: { userId: 'User' },
  MarketFile: { uploaderId: 'User' },
  MarketTraderPlan: { traderId: 'TraderProfile' },
  MarketSubscription: { traderId: 'TraderProfile' },
  MarketFeaturedPlacement: { traderId: 'TraderProfile' },
  // used market
  UsedListing: { sellerUserId: 'User' },
  UsedListingImageHash: { sellerUserId: 'User', listingId: 'UsedListing' },
  UsedFavorite: { userId: 'User' },
  UsedContactReveal: { buyerUserId: 'User', sellerUserId: 'User' },
  UsedSellerReview: { buyerUserId: 'User', sellerUserId: 'User' },
  UsedSeller: { userId: 'User' },
  UsedWantedAd: { buyerUserId: 'User' },
  UsedWantedReply: { sellerUserId: 'User' },
  UsedReport: { reporterUserId: 'User', sellerUserId: 'User', listingId: 'UsedListing', wantedId: 'UsedWantedAd' },
  // supplier side
  CommissionPayment: { traderId: 'TraderProfile' },
  ListingPriceHistory: { supplierId: 'TraderProfile' },
  GrowthQrCode: { traderId: 'TraderProfile' },
  PartnerApplication: { traderId: 'TraderProfile', phone: PHONE },
  BusinessMemberAction: { businessId: 'TraderProfile', ownerUserId: 'User', memberUserId: 'User' },
  // money that is only about this account
  PlatformCharge: { payerUserId: 'User' },
  WalletWithdrawal: { userId: 'User' },
  WalletAdjustmentRequest: { targetUserId: 'User' },
  FinancialDisposition: { customerId: 'User' },
  // growth
  ReferralCode: { userId: 'User' },
  Referral: { referrerId: 'User', referredUserId: 'User' },
  PilotWaitlistLead: { userId: 'User', phone: PHONE },
  // sign-in and assistant
  LoginLink: { userId: 'User' },
  EmailVerificationCode: { userId: 'User' },
  PhoneOtp: { phone: PHONE },
  ChatMarketDraft: { userId: 'User', chatId: CHAT },
  ChatMarketPhoto: { chatId: CHAT },
  IntegrationLinkChallenge: { userId: 'User' },
  ApprovalAssignment: { adminId: 'User' },
  // A trader's chat keeps no trader once he is gone (SetNull) and was then counted as a customer contact.
  WhatsAppConversation: { traderId: 'TraderProfile', phone: PHONE },
};

/** The row is somebody else's: it stays and only stops naming what is gone. */
export const RELEASE_FROM: Readonly<Record<string, Columns>> = {
  MarketDeal: { sellerUserId: 'User', traderId: 'TraderProfile', offerId: 'PartOffer', listingId: 'UsedListing' },
  DealConfirmReward: { traderId: 'TraderProfile' },
  MarketReport: { requestId: 'PartRequest', offerId: 'PartOffer' },
  MarketMaskAttempt: { requestId: 'PartRequest', threadId: 'MarketThread' },
  ServiceReport: { jobId: 'ServiceJob', offerId: 'ServiceJobOffer' },
  ServiceDeal: { revealId: 'ServiceContactReveal' },
  ServiceContract: { jobId: 'ServiceJob', renewalOfId: 'ServiceContract' },
  Tender: { awardedBidId: 'TenderBid', winnerRevealId: 'ServiceContactReveal' },
  UsedListing: { soldBuyerUserId: 'User', soldRevealId: 'UsedContactReveal', duplicateOfId: 'UsedListing' },
  UsedWantedReply: { listingId: 'UsedListing' },
  OrderItem: { reservedSupplierId: 'TraderProfile', pricedSupplierId: 'TraderProfile' },
  SupplierTask: { traderId: 'TraderProfile' },
  PartRequestAttribution: { shopTraderId: 'TraderProfile' },
  UserAttribution: { shopTraderId: 'TraderProfile' },
};

/** Left as it is, on purpose. */
export const KEEP_AS_IS: Readonly<Record<string, string>> = {
  ...because('who of the staff decided or acted: an audit trail on records that stay', [
    'TraderProfile.marketMutedById', 'ItemRequest.reviewedById', 'ListingPriceHistory.changedById',
    'CommissionPayment.submittedById', 'CommissionPayment.reviewedById',
    'DepositTransaction.performedById', 'WalletTransaction.createdById', 'WalletWithdrawal.processedById',
    'WalletAdjustmentRequest.requestedById', 'WalletAdjustmentRequest.decidedById',
    'FinancialDisposition.openedById', 'FinancialDisposition.decidedById', 'FinancialDisposition.completedById',
    'SupportTicketMessage.authorUserId', 'WhatsAppMessage.sentByUserId', 'MaintenanceInvoice.paidConfirmedById',
    'PartnerApplication.reviewedById', 'PartRequest.hiddenById', 'PartRequest.createdByAdminId',
    'PartRequestDispatch.invitedById', 'PartOffer.hiddenById', 'PartOffer.createdByAdminId',
    'SupplierTask.assigneeId', 'SupplierTask.createdById', 'MarketInvoice.resolvedById', 'MarketReport.resolvedById',
    'ServiceProviderProfile.hiddenById', 'ProviderWorkPhoto.hiddenById', 'ServiceJob.hiddenById', 'ServiceJobOffer.hiddenById',
    'ProviderSubscription.reviewedById', 'ServiceReport.resolvedById', 'Tender.hiddenById', 'TenderPayment.reviewedById',
    'UsedListing.reviewedById', 'UsedListing.hiddenById', 'UsedSeller.mutedById', 'UsedWantedAd.hiddenById', 'UsedReport.resolvedById',
    'MarketDeal.fulfilmentById', 'MarketSubscription.reviewedById', 'MarketFeaturedPlacement.createdById', 'MarketFeaturedPlacement.reviewedById',
    'GrowthQrCode.createdById', 'GrowthCampaignSpend.createdById', 'FaultCode.reviewedById', 'FaultCode.createdById', 'FaultCode.updatedById',
    'Referral.reviewedById', 'DealConfirmReward.reviewedById', 'PlatformCharge.reviewedById', 'IntegrationClient.createdById',
  ]),
  ...because('the permanent delete clears it by name (targets/user-owned.ts)', [
    'WalletTopup.reviewedById', 'ServiceRequest.paidConfirmedById', 'ServiceRequest.depositConfirmedById',
  ]),
  ...because('the row goes with its thread, job or offer (foreign key)', [
    'MarketThread.customerId', 'MarketThread.traderUserId', 'MarketMessage.senderUserId',
    'MarketInvoice.traderId', 'MarketInvoice.customerId', 'MarketInvoice.traderUserId',
    'ServiceBooking.userId', 'ServiceBooking.providerId', 'TenderParticipant.traderId',
  ]),
  ...because('money already settled on a job that belongs to its customer', ['ServiceJobReport.providerId', 'ServiceJobSettlement.providerId']),
  ...because('usage events are matched in events.ts', ['AnalyticsEvent.userId']),
  ...because('files: private ones are removed (footprint.ts); photos may be in the catalogue and receipts back a payment', ['UploadedAsset.uploaderId']),
  ...because('an id in the partner’s own system', ['ExternalAccountLink.externalUserId', 'IntegrationLinkChallenge.externalUserId']),
};

function because(why: string, columns: string[]): Record<string, string> {
  return Object.fromEntries(columns.map((c) => [c, why]));
}

export interface LooseRef {
  model: string;
  column: string;
  to: string;
}

const flat = (map: Readonly<Record<string, Columns>>): LooseRef[] =>
  Object.entries(map).flatMap(([model, cols]) => Object.entries(cols).map(([column, to]) => ({ model, column, to })));

export const DELETE_REFS: readonly LooseRef[] = flat(DELETE_WITH);
export const RELEASE_REFS: readonly LooseRef[] = flat(RELEASE_FROM);
