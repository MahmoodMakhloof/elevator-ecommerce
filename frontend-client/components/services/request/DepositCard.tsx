"use client";

import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { ReceiptUploadCard } from "@/components/services/request/ReceiptUploadCard";
import type { ServiceRequest } from "@/lib/services/types";
import type { CabinPaymentDetails } from "@/lib/cabin/types";

interface Props {
  request: ServiceRequest;
  paymentDetails: CabinPaymentDetails | null;
  onDone: () => void | Promise<void>;
}

/**
 * ACCEPTED-status card: the execution deposit receipt. Only rendered by the
 * caller when `depositStatus` is PENDING or RECEIPT_SUBMITTED — re-upload is
 * allowed while the admin's review is pending.
 */
export function DepositCard({ request, paymentDetails, onDone }: Props) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const amount = request.depositAmount ?? request.quote?.depositAmount ?? 0;

  return (
    <ReceiptUploadCard
      title={ar ? "دفع مقدم التنفيذ" : "Pay the execution deposit"}
      amount={amount}
      amountLabel={{ ar: "قيمة المقدم", en: "Deposit amount" }}
      details={paymentDetails}
      rejectedReason={request.depositRejectedReason}
      awaitingReview={request.depositStatus === "RECEIPT_SUBMITTED"}
      onSubmit={async (receiptUrl, reference) => {
        await apiClient.submitServiceDepositReceipt(request.id, { receiptUrl, reference });
        toast.success(ar ? "تم إرسال إيصال المقدم" : "Deposit receipt submitted");
        await onDone();
      }}
    />
  );
}
