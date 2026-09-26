"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Clock, Landmark, Loader2, Upload } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils";
import type { Order } from "@/lib/types";
import { InstapayPayBox } from "@/components/payments/InstapayPayBox";

interface Props {
  order: Order;
  /** Called after a receipt is successfully submitted so the caller can reload the order. */
  onDone: () => void;
}

/** Read-only row in the platform bank-details block. */
function DetailRow({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="font-mono text-sm font-medium text-foreground" dir="ltr">
        {value}
      </span>
    </div>
  );
}

export function OrderPaymentReceiptCard({ order, onDone }: Props) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [receiptUrl, setReceiptUrl] = useState("");
  const [reference, setReference] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Nothing owed (historical COD, or already confirmed) — no
  // card at all. Only PENDING (awaiting a first/replacement receipt) and
  // RECEIPT_SUBMITTED (awaiting admin review) are actionable here.
  if (order.depositStatus !== "PENDING" && order.depositStatus !== "RECEIPT_SUBMITTED") {
    return null;
  }

  const awaitingReview = order.depositStatus === "RECEIPT_SUBMITTED";
  // depositPercent >= 1 means the customer chose to prepay the whole order by
  // transfer, not a partial deposit — the copy must not call that a عربون.
  const isFullPrepayment = Number(order.depositPercent ?? 0) >= 1;
  // A rejection can be showing while status is back to PENDING (backend
  // clears the reason only when a new receipt is submitted), so this alert
  // and the "resubmit" wording apply whether or not review is in progress.
  const wasRejected = Boolean(order.paymentReceiptRejectedReason);
  const isResubmission = awaitingReview || wasRejected;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const res = await apiClient.uploadReceipt(file);
      setReceiptUrl(res?.url ?? "");
    } catch {
      setError(ar ? "تعذّر رفع صورة الإيصال. حاول مرة أخرى." : "Could not upload the receipt image. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!receiptUrl) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.submitOrderPaymentReceipt(order.id, receiptUrl, reference.trim() || undefined);
      setReceiptUrl("");
      setReference("");
      onDone();
    } catch {
      setError(ar ? "تعذّر إرسال الإيصال. حاول مرة أخرى." : "Could not submit the receipt. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="border-electric/30">
      <CardContent className="space-y-5 p-5">
        <div className="flex items-start gap-2">
          <Landmark className="mt-0.5 size-5 shrink-0 text-electric" />
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              {isFullPrepayment
                ? ar ? "الدفع بالتحويل البنكي" : "Payment by bank transfer"
                : ar ? "عربون التأكيد بالتحويل البنكي" : "Confirmation deposit by bank transfer"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {isFullPrepayment
                ? ar
                  ? "هذا الطلب مدفوع بالكامل مقدمًا. حوّل المبلغ إلى حساب المنصة أدناه ثم ارفع صورة الإيصال."
                  : "This order is prepaid in full. Transfer the amount to the platform account below, then upload the receipt."
                : ar
                  ? "طلبك محجوز لحد ما يوصل العربون. حوّله على حساب المنصة أو بإنستاباي، وبعدها ارفع صورة الإيصال. الباقي بتدفعه كاش عند الاستلام."
                  : "Your order is on hold until the transfer arrives. Transfer the amount to the platform account below, then upload the receipt."}
            </p>
          </div>
        </div>

        {/* Amount */}
        <div className="flex flex-wrap items-end justify-between gap-2 rounded-lg bg-accent/60 p-4">
          <div>
            <p className="text-xs text-muted-foreground">
              {isFullPrepayment
                ? ar ? "المبلغ المطلوب تحويله" : "Amount to transfer"
                : ar ? "قيمة العربون" : "Deposit amount"}
            </p>
            <p className="text-2xl font-bold tabular-nums text-foreground" dir="ltr">
              {formatCurrency(order.depositAmount ?? 0)}
            </p>
          </div>
          {!isFullPrepayment && order.depositPercent ? (
            <div className="text-end text-xs text-muted-foreground">
              <p>
                {ar
                  ? `${Math.round(Number(order.depositPercent) * 100)}% من إجمالي الطلب`
                  : `${Math.round(Number(order.depositPercent) * 100)}% of the order total`}
              </p>
              <p className="mt-0.5">
                {ar
                  ? `والباقي ${formatCurrency(Math.max(0, Number(order.total) - Number(order.depositAmount ?? 0)))} كاش عند الاستلام`
                  : `Balance ${formatCurrency(Math.max(0, Number(order.total) - Number(order.depositAmount ?? 0)))} in cash on delivery`}
              </p>
            </div>
          ) : null}
        </div>

        {/* Platform bank details */}
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Landmark className="size-4 text-primary" />
            {ar ? "بيانات تحويل المنصة" : "Platform transfer details"}
          </div>
          {order.companyAccount ? (
            <>
              <div className="divide-y divide-border rounded-lg border border-border bg-card px-4">
                <DetailRow label={ar ? "اسم البنك" : "Bank name"} value={order.companyAccount.bankName} />
                <DetailRow label={ar ? "اسم الحساب" : "Account name"} value={order.companyAccount.accountName} />
                <DetailRow label={ar ? "رقم الحساب" : "Account number"} value={order.companyAccount.accountNumber} />
                <DetailRow label={ar ? "الآيبان (IBAN)" : "IBAN"} value={order.companyAccount.iban} />
                <DetailRow label={ar ? "إنستاباي" : "InstaPay"} value={order.companyAccount.instapay} />
              </div>
              <InstapayPayBox link={order.companyAccount.instapayLink} className="mt-3" />
            </>
          ) : (
            <Alert variant="warning">
              <AlertDescription>
                {ar
                  ? "بيانات الدفع غير متوفرة حاليًا. يُرجى التواصل مع الدعم لإتمام التحويل."
                  : "Payment details aren't available right now. Please contact support to complete the transfer."}
              </AlertDescription>
            </Alert>
          )}
        </div>

        {/* Under-review notice */}
        {awaitingReview && (
          <Alert variant="info">
            <Clock className="size-4" />
            <AlertDescription>
              <p className="font-medium">{ar ? "إيصالك قيد المراجعة" : "Your receipt is under review"}</p>
              <p className="mt-1">
                {ar
                  ? "استلمنا إيصالك وجاري التحقق من وصول المبلغ. سنخطرك فور التأكيد. يمكنك رفع إيصال جديد إذا لزم الأمر."
                  : "We have your receipt and are verifying the transfer. We'll notify you once it's confirmed. You can upload a new receipt if needed."}
              </p>
            </AlertDescription>
          </Alert>
        )}

        {/* Rejection notice */}
        {order.paymentReceiptRejectedReason && (
          <Alert variant="destructive">
            <AlertDescription>
              <p className="font-medium">{ar ? "لم يتم تأكيد الإيصال السابق" : "Your previous receipt wasn't confirmed"}</p>
              <p className="mt-1">
                {ar ? "السبب: " : "Reason: "}
                {order.paymentReceiptRejectedReason}
              </p>
            </AlertDescription>
          </Alert>
        )}

        {/* Receipt upload + reference form */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="order-payment-reference">
              {ar ? "رقم مرجع التحويل (اختياري)" : "Transfer reference (optional)"}
            </Label>
            <Input
              id="order-payment-reference"
              value={reference}
              dir="ltr"
              placeholder={ar ? "مثال: 1234567890" : "e.g. 1234567890"}
              onChange={(e) => setReference(e.target.value)}
              disabled={uploading || submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="order-payment-receipt">{ar ? "صورة الإيصال" : "Receipt photo"}</Label>
            <input
              id="order-payment-receipt"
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
                size="sm"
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
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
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
      </CardContent>
    </Card>
  );
}
