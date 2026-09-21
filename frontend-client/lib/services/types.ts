/**
 * Storefront mirror of the backend's service-request domain (inspection-led
 * elevator installation/maintenance bookings). Field names mirror
 * `backend/prisma/schema.prisma` models `ServiceRequest` and `ServiceQuote`
 * exactly. Prisma `Decimal` fields arrive over the wire as strings (never
 * coerce to number client-side — format for display only), `DateTime` as ISO
 * strings, and the `Json` array columns as `string[] | null`.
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
  lineTotal: number;
}

export interface ServiceQuote {
  id: string;
  requestId: string;
  lines: ServiceQuoteLine[];
  subtotal: string;
  inspectionCredit: string;
  total: string;
  depositPercent: string;
  depositAmount: string;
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
  inspectionFee: string;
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
  depositAmount: string | null;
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

/** GET /public/services/config — anonymous. No payment details here on purpose. */
export interface ServicesConfig {
  fees: Record<ServiceType, number>;
  depositPercent: number;
  emergencyPhone: string;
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
  governorate: string;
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
