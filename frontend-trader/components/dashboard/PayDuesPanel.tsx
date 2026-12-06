"use client";

/**
 * «سدّد المستحقات» for one dues invoice (docs/STORE.md "Trader dues"): upload a
 * bank-transfer receipt (one receipt pays one payment; finance confirms it and
 * the invoice turns PAID), or settle it at once from money the platform holds
 * for this account when that covers the whole invoice.
 */

import * as React from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { apiClient, type DuesPayOptions } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import { useBusinessRole } from "@/lib/business-role";

export function PayDuesPanel({ invoiceId, onPaid }: { invoiceId: string; onPaid: () => void }) {
  const { t } = useI18n();
  // Paying dues is owner-only on the API (money.write): team members see a note instead.
  const isOwner = useBusinessRole() === "OWNER";
  const [opts, setOpts] = React.useState<DuesPayOptions | null>(null);
  const [receiptUrl, setReceiptUrl] = React.useState<string | null>(null);
  const [reference, setReference] = React.useState("");
  const [busy, setBusy] = React.useState<"upload" | "send" | "held" | null>(null);

  const load = React.useCallback(() => {
    apiClient.getDuesPayOptions(invoiceId).then(setOpts).catch(() => setOpts(null));
  }, [invoiceId]);
  React.useEffect(load, [load]);

  if (!opts || !opts.payable) return null;
  if (!isOwner) return <p className="rounded-lg border border-border p-4 text-sm text-muted-foreground">{t.balance.payOwnerOnly}</p>;
  const money = (n: number) => formatCurrency(n);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy("upload");
    try {
      setReceiptUrl((await apiClient.uploadReceipt(file)).url);
    } catch (err) {
      toast.error(getErrorMessage(err, t, t.balance.payFailed));
    } finally {
      setBusy(null);
    }
  };

  /** 409 PAYMENT_PENDING / INVOICE_NOT_PAYABLE get their own explanation. */
  const payError = (err: unknown) => {
    const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code;
    if (code === "PAYMENT_PENDING") return t.balance.payPendingConflict;
    if (code === "INVOICE_NOT_PAYABLE") return t.balance.payNotPayable;
    return getErrorMessage(err, t, t.balance.payFailed);
  };

  const send = async () => {
    if (!receiptUrl) return;
    setBusy("send");
    try {
      await apiClient.payDuesByTransfer(invoiceId, { receiptUrl, reference: reference.trim() || undefined });
      toast.success(t.balance.paySent);
      setReceiptUrl(null);
      setReference("");
      load();
      onPaid();
    } catch (err) {
      toast.error(payError(err));
      load();
    } finally {
      setBusy(null);
    }
  };

  const fromHeld = async () => {
    if (!window.confirm(t.balance.payFromHeldConfirm)) return;
    setBusy("held");
    try {
      await apiClient.payDuesFromHeld(invoiceId);
      toast.success(t.balance.payPaidFromHeld);
      load();
      onPaid();
    } catch (err) {
      toast.error(payError(err));
      load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <h3 className="text-sm font-semibold text-foreground">{t.balance.payTitle}</h3>
      <p className="text-sm">{interpolate(t.balance.payAmount, { amount: money(opts.amount) })}</p>
      {opts.pendingPayment ? (
        <p className="text-sm text-warning">{t.balance.payPending}</p>
      ) : (
        <>
          {opts.lastRejection ? (
            <p className="text-sm text-destructive">{interpolate(t.balance.payRejected, { reason: opts.lastRejection.reason ?? "" })}</p>
          ) : null}
          {opts.canPayFromHeld ? (
            <Button onClick={fromHeld} disabled={!!busy}>
              {interpolate(t.balance.payFromHeld, { amount: money(opts.heldForYou) })}
            </Button>
          ) : null}
          <p className="text-xs text-muted-foreground">{t.balance.payTransferHint}</p>
          <label className="text-sm">
            <span className="mb-1 block">{busy === "upload" ? t.balance.payUploading : t.balance.payAttach}</span>
            <input type="file" accept="image/*" disabled={!!busy} onChange={(e) => void upload(e.target.files?.[0])} />
          </label>
          {receiptUrl ? (
            <>
              <input
                className="rounded-md border border-border bg-background px-3 py-2 text-sm"
                dir="ltr"
                maxLength={120}
                placeholder={t.balance.payReference}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
              <Button onClick={send} disabled={!!busy}>
                {t.balance.paySend}
              </Button>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
