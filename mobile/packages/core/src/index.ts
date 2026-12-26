/**
 * @montra/core — everything shared by the customer and business apps.
 * Import only from '@montra/core' (not deep paths) so files can move freely.
 */

export { config, assetUrl, shelfPicture } from './config';

// HTTP client
export {
  http,
  request,
  upload,
  buildQuery,
  configureApi,
  ApiError,
  isApiError,
  apiErrorMessage,
  type Query,
  type QueryValue,
  type RequestOptions,
  type UploadFile,
} from './api/http';
export * from './api/types';

export { useIsOffline } from './api/connectivity';

// Domain APIs (namespaced so names like `list` never collide)
export * as authApi from './api/auth';
export * as geoApi from './api/geo';
export * as marketApi from './api/market';
export * as verificationApi from './api/verification';
export * as uploadsApi from './api/uploads';
export * as notificationsApi from './api/notifications';
export * as devicesApi from './api/devices';
// Owned and filled by feature agents (see mobile/AGENTS.md)
export * as storeApi from './api/store';
export * as partsApi from './api/parts';
export * as projectsApi from './api/projects';
// The lift price calculator: prices worked out on the phone from the owner's published list (projectsApi.liftPriceList)
export * as liftPrices from './calculator';
export * as traderApi from './api/trader';
export * as cabinApi from './api/cabin';
// PROVIDERS: technicians directory, «اطلب فني» jobs, provider mode (business app «خدمات»)
export * as servicesApi from './api/services';
// COMPLETE-SERVICES: maintenance contracts, «اتفقت مع مين؟» deal confirmation, trust badges
export * as contractsApi from './api/contracts';
// TENDERS: مناقصات (customer app create/manage/award; business app bidders)
export * as tendersApi from './api/tenders';
// USED-MARKET: سوق المستعمل (both apps: browse, list, «تواصل», wanted ads)
export * as usedApi from './api/used';
// BUSINESS ACCOUNT: unified inbox + team (business app)
export * as businessApi from './api/business';
// TRUST: unified trust profile (both apps; TrustCard in the UI kit)
export * as trustApi from './api/trust';
// Fault-code library (growth item 3).
export * as faultCodesApi from './api/faultCodes';
export type { FaultBrandSummary, FaultCodeDetail, FaultSearchHit, FaultSourceType } from './api/faultCodes';
export * as referralApi from './api/referral';
export * as pilotApi from './api/pilot';
export * as siteConfigApi from './api/siteConfig';
export type { MarketMode } from './api/siteConfig';
export type { PilotScope, PilotSection } from './api/pilot';
export type { ReferralMe, ReferralInviteState } from './api/referral';
// V2 role homes: GET /home/technician, /home/company (null on an older API)
export * as homeApi from './api/home';
// V10: «بانتظار إجابتك» (GET /me/pending-answers), both apps
export * as pendingAnswersApi from './api/pending';
export type { PendingAnswer, PendingAnswers, PendingAnswerType } from './api/pending';
export type { TechnicianHome, CompanyHome, CompanyProjectRequest, WaitingRequest, NearbyJob, HomeRequestCounts } from './api/home';
export type { PublicTrustProfile, TrustTarget, TrustKind, TrustBadgeKey, TrustRating } from './api/trust';

// Domain types, re-exported flat for convenience
export type { User, UserRole, ProType, TraderProfile, AuthSession, OtpRequestResult, VerifyOtpInput } from './api/auth';
export type { OtpChannel, AccountDeletionIssue, AccountDeletionPreview } from './api/auth';
export type { Country, Region, GeoDetection, CountryCommerce, DeliveryZone } from './api/geo';
export type {
  PartRequestStatus,
  ManagedOffer,
  PartOfferStatus,
  PartRequestSpecs,
  PlaceInfo,
  CategoryRef,
  CreatePartRequestInput,
  PartRequestSummary,
  PartRequestDetail,
  PartOffer,
  OfferOption,
  OfferTrader,
  TraderContact,
  OfferContact,
  TraderOpeningHours,
  TraderOpeningStatus,
  Requester,
  MyOffer,
  InboxItem,
  InboxTab,
  TraderInboxPage,
  TraderMarketRequest,
  SubmitOfferInput,
  TraderCategory,
  ServedCountries,
  MarketCategory,
  UpdatePartRequestInput,
  TraderMarketStats,
  LineKind,
  RequestLine,
  RequestLineInput,
  OfferLine,
  OfferLineInput,
  LineCoverage,
  MarketFileRef,
  // COMPLETE-MARKET
  DealOutcome,
  MarketDeal,
  MarketHint,
  RequestAlternatives,
  StoreMatch,
  UsedMatch,
  MarketPhase,
  TraderMarketPlan,
  // V10 follow-ups
  DeclineReason,
  TraderDealOutcome,
  TraderDealReport,
  // v11 quote cart
  BatchItemInput,
  CreateBatchInput,
  BatchCreated,
  BatchRequestRow,
  BatchView,
  BatchSibling,
  CatalogItemRef,
} from './api/market';
export { DECLINE_REASONS, NO_REVEAL_DEAL_OUTCOMES } from './api/market';
export type { DeclaredRole } from './api/auth';
export { DECLARED_ROLES } from './api/auth';
export type { WalletWithdrawal, WithdrawalMethod, WithdrawalStatus, RequestWithdrawalInput } from './api/store';
export { WITHDRAWAL_METHODS, WITHDRAWAL_DETAILS_MAX } from './api/store';
export type { TicketRef, TicketRefType } from './api/cabin';
export type { CloseJobDeal, AcceptContractInput } from './api/services';
export type { SoldDetails, ListingBuyer } from './api/used';
export type { CannotSourceResult } from './api/trader';
export { MAX_REQUEST_IMAGES, MAX_OFFER_OPTIONS, MAX_REQUEST_LINES, MAX_LINE_IMAGES, MAX_REQUEST_FILES, MAX_OFFER_FILES, MARKET_FILE_MAX_MB, MAX_BATCH_ITEMS, MAX_BATCH_QUANTITY } from './api/market';
export type { MyVerification, SubmitVerificationInput, ProDocKind, VerificationStatus } from './api/verification';
export type { AppNotification, NotificationType } from './api/notifications';
export type { DevicePlatform } from './api/devices';

// Session & roles
export { useSession, getSession, isSignedIn, onBeforeSignOut, holdSessionWhile, type SessionState, type SessionStatus } from './auth/session';
export * from './auth/roles';
export * from './auth/names';
export { PhoneOtpForm, type PhoneOtpFormProps } from './auth/PhoneOtpForm';
export { usePhoneOtp, OTP_CODE_LENGTH, type PhoneOtp, type UsePhoneOtpOptions } from './auth/usePhoneOtp';
export { DeleteAccountForm, type DeleteAccountFormProps } from './auth/DeleteAccountForm';

// i18n
export * from './i18n';

// Formatting
export * from './codes';
export * from './format';

// Device features
export * from './push';
export * from './appearance';
export * from './media';
export * from './marketChat';
export * from './charges';
// FAULT CODES: the display reader, the list and the code page (both apps)
export * from './faults';
export * from './guides';
export { pickDocuments, uploadDocument, guessMime, type PickedDocument, type PickDocumentsOptions, type PickDocumentsResult } from './media/documents';
export { StorageKeys, getItem, setItem, getJson, setJson } from './storage';
export { captureAppAttribution, appAttributionPayload, parseAppFirstTouch, type AppFirstTouch } from './attribution';

// Hooks
export { useApi, type UseApiResult, type UseApiOptions } from './hooks/useApi';
export { usePolling } from './hooks/usePolling';
export { useMarketMode, useMarketCopy } from './hooks/useMarketMode';
export { useSupportWhatsapp } from './hooks/useSiteConfig';
export { usePagedList, type PagedList, type PagedListOptions } from './hooks/usePagedList';
export {
  useServerPagedList,
  type ServerPagedList,
  type ServerPagedListOptions,
  type ServerPage,
  type ServerPageQuery,
  type ListCounts,
} from './hooks/useServerPagedList';
export {
  useUnreadNotifications,
  useUnreadNotificationsSync,
  unreadBadgeLabel,
  type UnreadNotificationsState,
} from './hooks/useUnreadNotifications';
export { useCountries, useRegions, getCountries, getRegions, detectCountry } from './hooks/useGeo';

// Error reporting (agent QUALITY; off unless EXPO_PUBLIC_SENTRY_DSN is set)
export { installMobileMonitoring, captureError, AppErrorBoundary, getMonitoringReporter } from './monitoring';

// Usage tracking (reorg 1B; docs/ANALYTICS.md)
export {
  configureUsage,
  trackUsage,
  flushUsage,
  setUsageOptOut,
  isUsageOptedOut,
  useUsageTracking,
  usageRouteEvent,
  usageScreenName,
  type UsageEventName,
  type UsageProps,
  type UsageSurface,
} from './analytics';

// «مساعد مونترا»: safe reply formatting (bold, line breaks, lists) — both apps
export { parseRichText, groupBlocks, type RichSpan, type RichBlock } from './chat/richText';

// UI kit
export * from './ui';

// Motion: feature scenes (v7 showcase) — customer + business storyboards, carousel, count-up
export * from './motion';
