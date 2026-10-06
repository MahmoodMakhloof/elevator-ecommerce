import type { apiClient } from "@/lib/api/client";

/** The checkout form state. Shape owned by `app/checkout/page.tsx` (sent as the order's address). */
export type CheckoutFormData = {
  fullName: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  governorate: string;
  postalCode: string;
  destinationSectionId: string;
};

export type SavedAddress = Awaited<ReturnType<typeof apiClient.getSavedAddresses>>[number];

export type CheckoutSection = { id: string; name: string; nameAr?: string };

export type TransferChoice = "FULL" | "DEPOSIT";
