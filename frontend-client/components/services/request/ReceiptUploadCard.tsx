"use client";

import { useId, useRef, useState } from "react";
import { CheckCircle2, Clock, Loader2, Receipt, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { PaymentDetailsCard } from "@/components/services/booking/PaymentDetailsCard";
import type { CabinPaymentDetails } from "@/lib/cabin/types";
import { RequestCardHeading } from "@/components/services/request/RequestCardHeading";

// Matches the backend's /upload/receipt limit (see `uploadReceipt` in
// lib/api/client.ts and the multer config it posts to).
const MAX_FILE_BYTES = 8 * 1024 * 1024;

interface Props {
  /** Already-translated heading, e.g. "دفع رسوم المعاينة" or "دفع مقدم التنفيذ". */
  title: string;
  /** Amount due, shown above the bank details via `PaymentDetailsCard`. */
  amount: number;
  /** Label above the amount box. Defaults to "Inspection fee" — `DepositCard` overrides this. */
  amountLabel?: { ar: string; en: string };
  /** Platform bank/InstaPay details, or null when unavailable. */
  details: CabinPaymentDetails | null;
  /** Admin's reason for rejecting a previously submitted receipt, if any. */
  rejectedReason?: string | null;
  /** True while a previously submitted receipt is still awaiting admin review — re-upload stays allowed. */
  awaitingReview?: boolean;
  /** Uploads a receipt image, then submits its URL + an optional reference. */
  onSubmit: (receiptUrl: string, reference?: string) => Promise<void>;
}

/**
 * Reused for both the inspection-fee receipt (PENDING_PAYMENT) and the
 * execution-deposit receipt (ACCEPTED, via `DepositCard`). Modeled on
 * `components/orders/OrderPaymentReceiptCard.tsx`, generalized so the caller
 * supplies the title/amount/rejection reason instead of reading an `Order`.
 */
export function ReceiptUploadCard({
  title,
  amount,
  amountLabel,
  details,
  rejectedReason,
  awaitingReview,
  onSubmit,
}: Props) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Per-card ids: /maintenance renders one card per unpaid invoice.
  const fieldId = useId();
  const referenceId = `${fieldId}-reference`;
  const fileId = `${fieldId}-file`;
  const [receiptUrl, setReceiptUrl] = useState("");
  const [reference, setReference] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isResubmission = Boolean(rejectedReason) || Boolean(awaitingReview);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);

    if (!file.type.startsWith("image/")) {
      setError(ar ? "الملف لازم يكون صورة." : "The file must be an image.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(ar ? "حجم الصورة أكبر من 8 ميجابايت." : "The image is larger than 8MB.");
      return;
    }

    setUploading(true);
    try {
      const res = await apiClient.uploadReceipt(file);
      setReceiptUrl(res?.url ?? "");
    } catch {
      setError(
        ar
          ? "تعذّر رفع صورة الإيصال. حاول مرة أخرى."
          : "Could not upload the receipt image. Please try again.",
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!receiptUrl) return;
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(receiptUrl, reference.trim() || undefined);
      setReceiptUrl("");
      setReference("");
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data
        ?.message;
      setError(
        message ||
          (ar ? "تعذّر إرسال الإيصال. حاول مرة أخرى." : "Could not submit the receipt. Please try again."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="space-y-5 p-5 md:p-6">
      <RequestCardHeading
        icon={Receipt}
        title={title}
        description={
          ar
            ? "حوّل المبلغ إلى حساب المنصة أدناه ثم ارفع صورة الإيصال."
            : "Transfer the amount to the platform account below, then upload the receipt."
        }
      />

      <PaymentDetailsCard details={details} amount={amount} isLoggedIn amountLabel={amountLabel} />

      {awaitingReview && (
        <Alert variant="info">
          <Clock className="size-4" />
          <AlertDescription>
            <p className="font-medium">{ar ? "إيصالك قيد المراجعة" : "Your receipt is under review"}</p>
            <p className="mt-1">
              {ar
                ? "استلمنا إيصالك وجاري التحقق من وصول المبلغ. يمكنك رفع إيصال جديد إذا لزم الأمر."
                : "We have your receipt and are verifying the transfer. You can upload a new receipt if needed."}
            </p>
          </AlertDescription>
        </Alert>
      )}

      {rejectedReason && (
        <Alert variant="destructive">
          <AlertDescription>
            <p className="font-medium">
              {ar ? "لم يتم تأكيد الإيصال السابق" : "Your previous receipt wasn't confirmed"}
            </p>
            <p className="mt-1">
              {ar ? "السبب: " : "Reason: "}
              {rejectedReason}
            </p>
          </AlertDescription>
        </Alert>
      )}

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={referenceId}>
            {ar ? "رقم مرجع التحويل (اختياري)" : "Transfer reference (optional)"}
          </Label>
          <Input
            id={referenceId}
            value={reference}
            dir="ltr"
            placeholder={ar ? "مثال: 1234567890" : "e.g. 1234567890"}
            onChange={(e) => setReference(e.target.value)}
            disabled={uploading || submitting}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={fileId}>{ar ? "صورة الإيصال" : "Receipt photo"}</Label>
          <input
            id={fileId}
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="touch"
              disabled={uploading || submitting}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
              {uploading
                ? ar ? "جارٍ الرفع…" : "Uploading…"
                : isResubmission
                  ? ar ? "رفع إيصال جديد" : "Upload new receipt"
                  : ar ? "رفع الإيصال" : "Upload receipt"}
            </Button>
            {receiptUrl && !uploading && (
              <span className="inline-flex items-center gap-1.5 text-caption font-medium text-success">
                <CheckCircle2 className="size-4" />
                {ar ? "تم الرفع" : "Uploaded"}
              </span>
            )}
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Button
          type="button"
          variant="electric"
          size="touch"
          className="w-full sm:w-auto"
          disabled={!receiptUrl || uploading || submitting}
          onClick={handleSubmit}
        >
          {submitting && <Loader2 className="size-4 animate-spin" />}
          {submitting
            ? ar ? "جارٍ الإرسال…" : "Submitting…"
            : isResubmission
              ? ar ? "إعادة إرسال الإيصال" : "Resubmit receipt"
              : ar ? "إرسال الإيصال" : "Submit receipt"}
        </Button>
      </div>
    </Card>
  );
}
