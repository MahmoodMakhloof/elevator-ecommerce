/**
 * Storefront mirror of the backend's service-request domain (inspection-led
 * elevator installation/maintenance bookings). Field names mirror
 * `backend/prisma/schema.prisma` models `ServiceRequest` and `ServiceQuote`
 * exactly. `DateTime` columns arrive as ISO strings, and the `Json` array
 * columns as `string[] | null`.
 *
 * Prisma `Decimal` columns do NOT arrive as strings here: the global
 * `DecimalSerializationInterceptor` (backend/src/common/interceptors/
 * decimal-serialization.interceptor.ts, registered in
 * backend/src/common/configure-app.ts) walks every response and converts
 * `Prisma.Decimal` instances to plain JS numbers before they reach the wire —
 * matching the precedent in `frontend-client/lib/cabin/types.ts`. So every
 * `Decimal`-backed field below is typed `number`. The one exception is
 * `ServiceQuoteLine.lineTotal`, which is computed and stored as a plain string
 * (via `.toFixed(2)`) inside the quote's `Json` `lines` column — it is never a
 * `Prisma.Decimal` instance, so the interceptor never touches it.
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
  // String, not number: computed via `.toFixed(2)` into the quote's Json
  // `lines` column on the backend, so it is never a Prisma.Decimal instance
  // and the global decimal-serialization interceptor never converts it.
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
  /** Bumped on each revision; accepting sends the one on screen. */
  revision: number;
  acceptedAt: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceRequest {
  id: string;
  referenceCode: string;
  customerId: string;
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

/**
 * GET /public/services/config — anonymous. No payment details here on
 * purpose. `fees` is the settings-level default per type (used only as the
 * coverage fallback on the backend); `minFees` is the lowest resolved fee
 * across that type's enabled, active governorates — null when the type has
 * no coverage at all. The storefront shows `minFees` ("starting from"), never
 * `fees`, since the exact fee is only known once a governorate is chosen.
 */
export interface ServicesConfig {
  fees: Record<ServiceType, number>;
  minFees: Record<ServiceType, number | null>;
  depositPercent: number;
  emergencyPhone: string;
}

/**
 * One row of GET /public/services/coverage?type=<ServiceType> — a governorate
 * (`Section`) Montra serves for that service type, with its resolved fee
 * (the section's own override, or the type's settings default). Mirrors
 * `backend/src/service-requests/service-coverage.service.ts`'s
 * `PublicCoverageRow`.
 */
export interface ServiceCoverageRow {
  sectionId: string;
  name: string;
  nameAr: string | null;
  fee: number;
}

export type ServiceBuildingType =
  | "RESIDENTIAL"
  | "COMMERCIAL"
  | "MEDICAL"
  | "HOTEL"
  | "OTHER";

export type ServicePreferredSlot = "MORNING" | "AFTERNOON" | "EVENING";

export interface CreateServiceRequestInput {
  type: ServiceType;
  buildingType: ServiceBuildingType;
  floors: number;
  stops?: number;
  capacityKg?: number;
  doorType?: string;
  existingBrand?: string;
  problemDescription?: string;
  photoUrls?: string[];
  /** Which governorate the visit is booked into — a `Section` id. The server
   * resolves the fee and the human-readable governorate label from this;
   * see `backend/src/service-requests/dto/service-request.dto.ts`. */
  sectionId: string;
  city: string;
  street: string;
  landmark?: string;
  mapUrl?: string;
  contactName: string;
  contactPhone: string;
  altPhone?: string;
  whatsapp?: string;
  preferredDate?: string;
  preferredSlot?: ServicePreferredSlot;
}
