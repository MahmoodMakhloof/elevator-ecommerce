"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Upload,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { InstapayPayBox } from "@/components/payments/InstapayPayBox";

interface Props {
  onDone: () => void;
}

type Phase = "form" | "receipt";

interface TopupResult {
  id: string;
  referenceCode: string;
  status: string;
  [key: string]: unknown;
}

interface CompanyAccount {
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  iban?: string;
  instapay?: string;
  instapayLink?: string;
  [key: string]: unknown;
}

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

export function WalletTopUpCard({ onDone }: Props) {
  const { t } = useI18n();
  const tw = t.wallet;
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Phase 1 state
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"BANK_TRANSFER" | "INSTAPAY">("BANK_TRANSFER");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Phase 2 state
  const [phase, setPhase] = useState<Phase>("form");
  const [topup, setTopup] = useState<TopupResult | null>(null);
  const [companyAccount, setCompanyAccount] = useState<CompanyAccount | null>(null);
  const [receiptUrl, setReceiptUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleCreate = async () => {
    const parsed = parseFloat(amount);
    if (!parsed || parsed <= 0) return;
    setCreateError(null);
    setCreating(true);
    try {
      const res = await apiClient.createWalletTopup({ amount: parsed, method });
      setTopup(res.topup as TopupResult);
      setCompanyAccount((res.companyAccount as CompanyAccount) ?? null);
      setPhase("receipt");
    } catch {
      setCreateError(tw.submitError);
    } finally {
      setCreating(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const res = await apiClient.uploadReceipt(file);
      setReceiptUrl(res?.url ?? "");
    } catch {
      setUploadError(tw.uploadError);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!topup || !receiptUrl) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      await apiClient.submitWalletTopupReceipt(topup.id, receiptUrl);
      onDone();
    } catch {
      setSubmitError(tw.submitError);
    } finally {
      setSubmitting(false);
    }
  };

  if (phase === "receipt" && topup) {
    return (
      <Card>
        <CardContent className="space-y-5 p-5">
          <div className="flex items-start gap-2">
            <CreditCard className="mt-0.5 size-5 shrink-0 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">{tw.topUp}</h2>
          </div>

          {/* Company account details */}
          {companyAccount && (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {tw.companyAccount}
              </p>
              <div className="divide-y divide-border rounded-lg border border-border bg-card px-4">
                <DetailRow label={t.cabinDeposit.bankName} value={companyAccount.bankName} />
                <DetailRow label={t.cabinDeposit.accountName} value={companyAccount.accountName} />
                <DetailRow label={t.cabinDeposit.accountNumber} value={companyAccount.accountNumber} />
                <DetailRow label={t.cabinDeposit.iban} value={companyAccount.iban} />
                <DetailRow label={tw.instapay} value={companyAccount.instapay} />
              </div>
              <InstapayPayBox link={companyAccount.instapayLink} className="mt-3" />
            </div>
          )}

          {/* Reference code */}
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
            <p className="mb-1 text-xs text-muted-foreground">{tw.referenceNote}</p>
            <p className="font-mono text-base font-bold tracking-widest text-primary" dir="ltr">
              {topup.referenceCode}
            </p>
          </div>

          {/* Receipt upload */}
          <div className="space-y-2">
            <Label>{tw.uploadReceipt}</Label>
            <input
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
                {uploading ? tw.uploading : tw.uploadReceipt}
              </Button>
              {receiptUrl && !uploading && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                  <CheckCircle2 className="size-4" />
                  {t.cabinDeposit.uploaded}
                </span>
              )}
            </div>

            {uploadError && (
              <Alert variant="destructive">
                <AlertDescription>{uploadError}</AlertDescription>
              </Alert>
            )}
            {submitError && (
              <Alert variant="destructive">
                <AlertDescription>{submitError}</AlertDescription>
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
              {submitting ? tw.submitting : tw.submit}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Phase 1: form
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start gap-2">
          <CreditCard className="mt-0.5 size-5 shrink-0 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">{tw.topUp}</h2>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="topup-amount">{tw.amount}</Label>
          <Input
            id="topup-amount"
            type="number"
            min="1"
            step="1"
            dir="ltr"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={creating}
            placeholder="0"
          />
        </div>

        <div className="space-y-1.5">
          <Label>{tw.method}</Label>
          <div className="flex flex-wrap gap-2">
            {(["BANK_TRANSFER", "INSTAPAY"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={
                  "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors " +
                  (method === m
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground")
                }
              >
                {m === "BANK_TRANSFER" ? tw.bankTransfer : tw.instapay}
              </button>
            ))}
          </div>
        </div>

        {createError && (
          <Alert variant="destructive">
            <AlertDescription>{createError}</AlertDescription>
          </Alert>
        )}

        <Button
          type="button"
          variant="electric"
          className="w-full sm:w-auto"
          disabled={!amount || parseFloat(amount) <= 0 || creating}
          onClick={handleCreate}
        >
          {creating && <Loader2 className="size-4 animate-spin" />}
          {creating ? tw.submitting : tw.topUp}
        </Button>
      </CardContent>
    </Card>
  );
}
