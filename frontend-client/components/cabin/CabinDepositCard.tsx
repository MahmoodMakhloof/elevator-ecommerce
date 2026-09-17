"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Landmark,
  Loader2,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import {
  cabinDepositLabel,
  cabinDepositVariant,
  CABIN_DEPOSIT_TIMELINE,
} from "@/lib/cabin/status";
import type { CabinOrder, CabinPaymentDetails } from "@/lib/cabin/types";
import { formatCurrency } from "@/lib/utils";

interface Props {
  order: CabinOrder;
  /** Called with the updated order after a receipt is submitted. */
  onUpdated?: (order: CabinOrder) => void;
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

/** Happy-path deposit timeline (PENDING → RECEIPT_SUBMITTED → CONFIRMED → SETTLED). */
function DepositTimeline({ order }: { order: CabinOrder }) {
  const { t, locale } = useI18n();
  const currentIdx = CABIN_DEPOSIT_TIMELINE.indexOf(order.depositStatus);
  // Off-path terminal states aren't on the timeline — show only the badge.
  const onTimeline = currentIdx >= 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t.cabinDeposit.statusTitle}
        </p>
        <Badge variant={cabinDepositVariant(order.depositStatus)}>
          {cabinDepositLabel(order.depositStatus, locale)}
        </Badge>
      </div>
      {onTimeline && (
        <ol className="flex items-center gap-1.5">
          {CABIN_DEPOSIT_TIMELINE.map((step, i) => {
            const reached = i <= currentIdx;
            return (
              <li key={step} className="flex flex-1 flex-col items-center gap-1.5">
                <div className="flex w-full items-center gap-1.5">
                  <span
                    className={
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold " +
                      (reached
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground")
                    }
                  >
                    {i + 1}
                  </span>
                  {i < CABIN_DEPOSIT_TIMELINE.length - 1 && (
                    <span
                      className={
                        "h-0.5 flex-1 rounded-full " +
                        (i < currentIdx ? "bg-primary" : "bg-border")
                      }
                    />
                  )}
                </div>
                <span
                  className={
                    "text-center text-[11px] leading-tight " +
                    (reached ? "text-foreground" : "text-muted-foreground")
                  }
                >
                  {cabinDepositLabel(step, locale)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function CabinDepositCard({ order, onUpdated }: Props) {
  const { t, locale } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [paymentDetails, setPaymentDetails] = useState<CabinPaymentDetails | null>(null);
  const [paymentLoaded, setPaymentLoaded] = useState(false);

  const [receiptUrl, setReceiptUrl] = useState<string>(order.depositReceiptUrl ?? "");
  const [reference, setReference] = useState<string>(order.depositReference ?? "");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const isActionable =
    order.depositStatus === "PENDING" || order.depositStatus === "RECEIPT_SUBMITTED";
  const underReview = order.depositStatus === "RECEIPT_SUBMITTED";

  useEffect(() => {
    if (!isActionable) return;
    let active = true;
    apiClient
      .getCabinPaymentDetails()
      .then((d) => {
        if (active) setPaymentDetails(d);
      })
      .catch(() => {
        if (active) setPaymentDetails(null);
      })
      .finally(() => {
        if (active) setPaymentLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [isActionable]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSuccess(false);
    setUploading(true);
    try {
      const res = await apiClient.uploadReceipt(file);
      setReceiptUrl(res?.url ?? "");
    } catch {
      setError(t.cabinDeposit.uploadError);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!receiptUrl || !reference.trim()) return;
    setError(null);
    setSuccess(false);
    setSubmitting(true);
    try {
      const updated = await apiClient.submitCabinDepositReceipt(order.id, {
        receiptUrl,
        reference: reference.trim(),
      });
      setSuccess(true);
      onUpdated?.(updated);
    } catch {
      setError(t.cabinDeposit.submitError);
    } finally {
      setSubmitting(false);
    }
  };

  // Non-actionable states still show the status timeline/badge for context.
  if (!isActionable) {
    if (order.depositStatus === "NOT_REQUIRED") return null;
    return (
      <Card>
        <CardContent className="p-5">
          <DepositTimeline order={order} />
        </CardContent>
      </Card>
    );
  }

  const canSubmit = !!receiptUrl && !!reference.trim() && !uploading && !submitting;
  // depositPercent is a fraction (0.4 = 40%), and the copy already carries the
  // "%" sign — printing it raw showed a 40% deposit as "0.4% of the order".
  const percentText = t.cabinDeposit.percentNote.replace(
    "{percent}",
    String(Math.round(order.depositPercent * 100)),
  );

  return (
    <Card className="border-electric/30">
      <CardContent className="space-y-5 p-5">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-electric" />
          <div>
            <h2 className="text-sm font-semibold text-foreground">{t.cabinDeposit.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {t.cabinDeposit.heldInEscrow}
            </p>
          </div>
        </div>

        {/* Amount */}
        <div className="flex flex-wrap items-end justify-between gap-2 rounded-lg bg-accent/60 p-4">
          <div>
            <p className="text-xs text-muted-foreground">{t.cabinDeposit.amountLabel}</p>
            <p className="text-2xl font-bold tabular-nums text-foreground">
              {formatCurrency(order.depositAmount, locale, order.currency)}
            </p>
          </div>
          {order.depositPercent > 0 && (
            <span className="text-xs text-muted-foreground">{percentText}</span>
          )}
        </div>

        {/* Status timeline */}
        <DepositTimeline order={order} />

        {/* Platform bank details */}
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Landmark className="size-4 text-primary" />
            {t.cabinDeposit.bankDetailsTitle}
          </div>
          {!paymentLoaded ? (
            <p className="text-sm text-muted-foreground">…</p>
          ) : paymentDetails ? (
            <div className="divide-y divide-border rounded-lg border border-border bg-card px-4">
              <DetailRow label={t.cabinDeposit.bankName} value={paymentDetails.bankName} />
              <DetailRow label={t.cabinDeposit.accountName} value={paymentDetails.accountName} />
              <DetailRow
                label={t.cabinDeposit.accountNumber}
                value={paymentDetails.accountNumber}
              />
              <DetailRow label={t.cabinDeposit.iban} value={paymentDetails.iban} />
              <DetailRow label={t.cabinDeposit.instapay} value={paymentDetails.instapay} />
            </div>
          ) : (
            <Alert variant="warning">
              <AlertDescription>{t.cabinDeposit.noBankDetails}</AlertDescription>
            </Alert>
          )}
        </div>

        {/* Under-review notice */}
        {underReview && !success && (
          <Alert variant="info">
            <Clock className="size-4" />
            <AlertDescription>
              <p className="font-medium">{t.cabinDeposit.underReviewTitle}</p>
              <p className="mt-1">{t.cabinDeposit.underReviewBody}</p>
            </AlertDescription>
          </Alert>
        )}

        {/* Receipt upload + reference form */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="deposit-receipt">{t.cabinDeposit.receiptLabel}</Label>
            <input
              id="deposit-receipt"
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
                {uploading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                {uploading
                  ? t.cabinDeposit.uploading
                  : underReview
                    ? t.cabinDeposit.reupload
                    : t.cabinDeposit.uploadReceipt}
              </Button>
              {receiptUrl && !uploading && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                  <CheckCircle2 className="size-4" />
                  {t.cabinDeposit.uploaded}
                </span>
              )}
            </div>
            {receiptUrl && (
              <a
                href={receiptUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
              >
                <ExternalLink className="size-3.5" />
                {t.cabinDeposit.viewReceipt}
              </a>
            )}
            <p className="text-xs text-muted-foreground">{t.cabinDeposit.receiptHint}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="deposit-reference">{t.cabinDeposit.referenceLabel}</Label>
            <Input
              id="deposit-reference"
              value={reference}
              dir="ltr"
              placeholder={t.cabinDeposit.referencePlaceholder}
              onChange={(e) => setReference(e.target.value)}
              disabled={submitting}
            />
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {success && (
            <Alert variant="success">
              <CheckCircle2 className="size-4" />
              <AlertDescription>{t.cabinDeposit.submitSuccess}</AlertDescription>
            </Alert>
          )}

          <Button
            type="button"
            variant="electric"
            className="w-full sm:w-auto"
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting ? t.cabinDeposit.submitting : t.cabinDeposit.submit}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
