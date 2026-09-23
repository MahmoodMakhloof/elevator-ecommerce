/**
 * Admin mirror of the backend's service-request domain (paid inspections that
 * lead into elevator installation/repair/maintenance/modernization work).
 * Field names mirror `backend/prisma/schema.prisma` models `ServiceRequest`
 * and `ServiceQuote` exactly, and this is a deliberate duplicate of
 * `frontend-client/lib/services/types.ts` + `labels.ts` — the admin app
 * cannot import from `frontend-client`, so keep the two in sync if the
 * backend contract changes.
 *
 * Prisma `Decimal` columns do NOT arrive as strings: the global
 * `DecimalSerializationInterceptor` (backend/src/common/interceptors/
 * decimal-serialization.interceptor.ts) converts every `Prisma.Decimal`
 * instance to a plain JS number before it reaches the wire. The one
 * exception is `ServiceQuoteLine.lineTotal`, computed via `.toFixed(2)` into
 * the quote's `Json` `lines` column, so it is never a `Prisma.Decimal`
 * instance and stays a string.
 */

export type ServiceType =
  | "NEW_INSTALLATION"
  | "REPAIR"
  | "MAINTENANCE_CONTRACT"
  | "MODERNIZATION";

export type ServiceRequestStatus =
  | "PENDING_PAYMENT"
  | "RECEIPT_SUBMITTED"
  | "PAID"
  | "SCHEDULED"
  | "INSPECTED"
  | "QUOTED"
  | "ACCEPTED"
  | "DECLINED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export type ServiceDepositStatus =
  | "NOT_DUE"
  | "PENDING"
  | "RECEIPT_SUBMITTED"
  | "CONFIRMED";

export interface ServiceQuoteLine {
  description: string;
  quantity: number;
  unitPrice: number;
  // String, not number — see file header.
  lineTotal: string;
}

export interface ServiceQuote {
  id: string;
  requestId: string;
  lines: ServiceQuoteLine[];
  subtotal: number;
  inspectionCredit: number;
  total: number;
  depositPercent: number;
  depositAmount: number;
  validUntil: string;
  notes: string | null;
  contractMonths: number | null;
  visitsPerMonth: number | null;
  acceptedAt: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceRequestCustomer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
}

export interface ServiceRequest {
  id: string;
  referenceCode: string;
  customerId: string;
  customer: ServiceRequestCustomer;
  type: ServiceType;
  status: ServiceRequestStatus;

  // Elevator
  buildingType: string;
  floors: number;
  stops: number | null;
  capacityKg: number | null;
  doorType: string | null;
  existingBrand: string | null;
  problemDescription: string | null;
  photoUrls: string[] | null;

  // Address
  governorate: string;
  city: string;
  street: string;
  landmark: string | null;
  mapUrl: string | null;

  // Contact
  contactName: string;
  contactPhone: string;
  altPhone: string | null;
  whatsapp: string | null;
  preferredDate: string | null;
  preferredSlot: string | null;

  // Inspection fee (snapshotted from settings at creation)
  inspectionFee: number;
  receiptUrl: string | null;
  receiptReference: string | null;
  receiptAt: string | null;
  receiptRejectedReason: string | null;
  paidAt: string | null;
  paidConfirmedById: string | null;

  // Visit
  scheduledAt: string | null;
  engineerName: string | null;
  engineerPhone: string | null;

  // Report
  reportFindings: string | null;
  reportAttachmentUrls: string[] | null;
  inspectedAt: string | null;

  // Execution deposit
  depositStatus: ServiceDepositStatus;
  depositAmount: number | null;
  depositReceiptUrl: string | null;
  depositReference: string | null;
  depositReceiptAt: string | null;
  depositRejectedReason: string | null;
  depositConfirmedAt: string | null;
  depositConfirmedById: string | null;

  cancelReason: string | null;
  cancelledAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;

  quote: ServiceQuote | null;
}

// ------------------------------------------------------------------ actions

/** PATCH /admin/service-requests/:id/schedule */
export interface ScheduleServiceVisitInput {
  scheduledAt: string; // ISO
  engineerName: string;
  engineerPhone?: string;
}

/** PATCH /admin/service-requests/:id/report */
export interface RecordServiceReportInput {
  findings: string;
  attachmentUrls?: string[];
}

export interface ServiceQuoteLineInput {
  description: string;
  quantity: number;
  unitPrice: number;
}

/** PUT /admin/service-requests/:id/quote */
export interface UpsertServiceQuoteInput {
  lines: ServiceQuoteLineInput[];
  depositPercent?: number; // 0-100
  validUntil: string; // ISO
  notes?: string;
  contractMonths?: number;
  visitsPerMonth?: number;
}

/** GET /admin/service-requests query params */
export interface ServiceRequestListParams {
  status?: ServiceRequestStatus;
  type?: ServiceType;
  q?: string;
  /** Same set the sidebar badge counts: a receipt (inspection or deposit) is
   * waiting for a human — reaches requests a plain `status` filter can't
   * (an ACCEPTED request with a deposit receipt waiting has no status of its
   * own). Mutually exclusive with `status` in practice: the "محتاج مراجعة"
   * tab sends this instead of a status. */
  needsAction?: boolean;
  page?: number;
  limit?: number;
}

/** Statuses ADMIN_CANCEL allows, mirroring backend/src/service-requests/
 * service-request.state.ts ALLOWED_FROM.ADMIN_CANCEL exactly. */
export const ADMIN_CANCELLABLE_STATUSES: ServiceRequestStatus[] = [
  "PENDING_PAYMENT",
  "RECEIPT_SUBMITTED",
  "PAID",
  "SCHEDULED",
  "INSPECTED",
  "QUOTED",
  "ACCEPTED",
];

// -------------------------------------------------------------------- labels

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  NEW_INSTALLATION: "تركيب أسانسير جديد",
  REPAIR: "إصلاح عطل",
  MAINTENANCE_CONTRACT: "عقد صيانة دورية",
  MODERNIZATION: "تحديث وتجديد",
};

export type StatusTone = "neutral" | "warning" | "info" | "success" | "danger";

export const SERVICE_STATUS_META: Record<
  ServiceRequestStatus,
  { label: string; tone: StatusTone }
> = {
  PENDING_PAYMENT: { label: "بانتظار دفع المعاينة", tone: "warning" },
  RECEIPT_SUBMITTED: { label: "محتاج مراجعة", tone: "info" },
  PAID: { label: "مدفوع", tone: "info" },
  SCHEDULED: { label: "متحدد ميعاد", tone: "info" },
  INSPECTED: { label: "تمت المعاينة", tone: "info" },
  QUOTED: { label: "عرض سعر", tone: "warning" },
  ACCEPTED: { label: "بانتظار المقدم", tone: "warning" },
  DECLINED: { label: "مرفوض العرض", tone: "neutral" },
  IN_PROGRESS: { label: "تنفيذ", tone: "info" },
  COMPLETED: { label: "مكتمل", tone: "success" },
  CANCELLED: { label: "ملغي", tone: "danger" },
};

export const SERVICE_DEPOSIT_STATUS_LABELS: Record<ServiceDepositStatus, string> = {
  NOT_DUE: "غير مطلوب بعد",
  PENDING: "بانتظار الدفع",
  RECEIPT_SUBMITTED: "إيصال مرسل",
  CONFIRMED: "مؤكد",
};

/** Quick-filter tabs on the admin queue. Not every status gets a tab — the
 * rest are still reachable through "الكل" and the detail page. */
export const SERVICE_STATUS_TABS: Array<{
  value: ServiceRequestStatus | "ALL";
  label: string;
}> = [
  { value: "ALL", label: "الكل" },
  { value: "RECEIPT_SUBMITTED", label: "محتاج مراجعة" },
  { value: "PAID", label: "مدفوع" },
  { value: "SCHEDULED", label: "متحدد ميعاد" },
  { value: "QUOTED", label: "عرض سعر" },
  { value: "IN_PROGRESS", label: "تنفيذ" },
  { value: "COMPLETED", label: "مكتمل" },
  { value: "CANCELLED", label: "ملغي" },
];

export const SERVICE_TYPE_OPTIONS: Array<{ value: ServiceType | "ALL"; label: string }> = [
  { value: "ALL", label: "كل الأنواع" },
  { value: "NEW_INSTALLATION", label: SERVICE_TYPE_LABELS.NEW_INSTALLATION },
  { value: "REPAIR", label: SERVICE_TYPE_LABELS.REPAIR },
  { value: "MAINTENANCE_CONTRACT", label: SERVICE_TYPE_LABELS.MAINTENANCE_CONTRACT },
  { value: "MODERNIZATION", label: SERVICE_TYPE_LABELS.MODERNIZATION },
];

/** Compact labels for the coverage table's column headers — the full
 * `SERVICE_TYPE_LABELS` wording is too wide for a four-column grid. */
export const SERVICE_TYPE_SHORT_LABELS: Record<ServiceType, string> = {
  NEW_INSTALLATION: "تركيب جديد",
  REPAIR: "إصلاح عطل",
  MAINTENANCE_CONTRACT: "عقد صيانة",
  MODERNIZATION: "تحديث",
};

/** Settings-registry key that holds the default inspection fee per type —
 * mirrors `backend/src/settings/settings-registry.ts`. A coverage row with
 * `inspectionFee: null` falls back to this value server-side. */
export const SERVICE_TYPE_DEFAULT_FEE_KEY: Record<ServiceType, string> = {
  NEW_INSTALLATION: "services.feeNewInstallation",
  REPAIR: "services.feeRepair",
  MAINTENANCE_CONTRACT: "services.feeMaintenanceContract",
  MODERNIZATION: "services.feeModernization",
};

export const SERVICE_TYPES: ServiceType[] = [
  "NEW_INSTALLATION",
  "REPAIR",
  "MAINTENANCE_CONTRACT",
  "MODERNIZATION",
];

// --------------------------------------------------------- governorate coverage

/**
 * Admin mirror of `backend/src/service-requests/service-coverage.service.ts`
 * (`AdminCoverageRow`). One row per active section (governorate), with all
 * four service types always present — a type with no `ServiceCoverage` row
 * yet in the DB still shows up here, defaulted to disabled/null, so the
 * admin grid always renders a full set of governorates × types.
 */
export interface ServiceCoverageEntry {
  type: ServiceType;
  isEnabled: boolean;
  /** Null means "use the default fee from settings for this type". */
  inspectionFee: number | null;
}

export interface AdminCoverageRow {
  sectionId: string;
  name: string;
  nameAr: string | null;
  /** Whether Montra ships parts orders to this governorate. */
  ordersEnabled: boolean;
  coverage: ServiceCoverageEntry[];
}

/** PUT /admin/service-requests/coverage body entry. */
export interface UpsertCoverageEntry {
  sectionId: string;
  type: ServiceType;
  isEnabled: boolean;
  inspectionFee?: number | null;
}

export function serviceStatusBadgeClass(tone: StatusTone): string {
  switch (tone) {
    case "success":
      return "bg-green-600 hover:bg-green-700 text-white";
    case "warning":
      return "bg-orange-500 hover:bg-orange-600 text-white";
    case "info":
      return "bg-blue-600 hover:bg-blue-700 text-white";
    case "danger":
      return "bg-red-600 hover:bg-red-700 text-white";
    default:
      return "bg-gray-400 hover:bg-gray-500 text-white";
  }
}

/**
 * Service-request dates (visit schedule, quote validity, receipt review) are
 * always Egypt wall-clock time, regardless of the admin's device timezone.
 */
export function formatCairoDate(
  input: string | Date,
  options?: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
    ...options,
  }).format(new Date(input));
}
