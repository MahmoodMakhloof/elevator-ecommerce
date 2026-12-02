"use client";

/**
 * «ادفع من المحفظة» for a held order or a cabin deposit (docs/STORE.md "Wallet").
 * Pays as much of the amount still due as the wallet covers; the rest stays a
 * bank transfer. Hidden when the admin switched it off or the balance is 0, and
 * while a transfer receipt is under review (paying again would collect twice).
 * Every pay intent carries an idempotency key: a retried tap never debits twice.
 */

import { useEffect, useRef, useState } from "react";
import { Wallet } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** One key per pay intent; kept across retries of the same intent. */
const newPayKey = () =>
  `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Arabic / English text for the wallet-pay refusals the backend sends. */
export function walletPayError(err: any, ar: boolean): string {
  const code = err?.response?.data?.code;
  if (code === "RECEIPT_PENDING_REVIEW") {
    return ar
      ? "إيصال التحويل قيد المراجعة الآن، فلا يمكن الدفع من المحفظة حتى تنتهي المراجعة."
      : "Your transfer receipt is under review, so the wallet can't be used until the review ends.";
  }
  if (code === "NOTHING_TO_PAY") return ar ? "لا يوجد مبلغ مستحق للدفع على هذا الطلب." : "There is nothing left to pay on this order.";
  if (code === "INSUFFICIENT_BALANCE") return ar ? "رصيد المحفظة لا يكفي." : "Your wallet balance is not enough.";
  if (code === "WALLET_PAY_DISABLED") return ar ? "الدفع من المحفظة غير متاح حالياً." : "Paying from the wallet is not available right now.";
  return err?.response?.data?.message || (ar ? "تعذّر الدفع من المحفظة" : "Could not pay from the wallet");
}

export function WalletPayCard({
  due,
  walletPaid = 0,
  underReview = false,
  pay,
  onDone,
}: {
  due: number;
  walletPaid?: number;
  /** A transfer receipt is waiting for finance: no wallet pay until it is reviewed. */
  underReview?: boolean;
  pay: (idempotencyKey: string) => Promise<{ walletDebited: number; transferDue: number }>;
  onDone: () => void;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const [balance, setBalance] = useState(0);
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const payKey = useRef<string | null>(null);

  useEffect(() => {
    apiClient.getWallet().then((w: { balance?: number }) => setBalance(Math.max(0, Number(w?.balance ?? 0)))).catch(() => setBalance(0));
    apiClient.getPaymentOptions().then((o) => setEnabled(o.walletEnabled !== false)).catch(() => undefined);
  }, []);

  if (!(due > 0) && !(walletPaid > 0)) return null;
  const canPay = enabled && balance > 0 && due > 0 && !underReview;
  if (!canPay && !(walletPaid > 0) && !(underReview && enabled && balance > 0 && due > 0)) return null;
  const covers = balance >= due;

  const onPay = async () => {
    setBusy(true);
    payKey.current = payKey.current ?? newPayKey();
    try {
      const r = await pay(payKey.current);
      payKey.current = null;
      // The wallet balance just went down: keep the card from offering it again.
      setBalance((b) => Math.max(0, b - Number(r.walletDebited ?? 0)));
      toast.success(
        r.transferDue > 0
          ? ar
            ? `دُفع ${formatCurrency(r.walletDebited)} من المحفظة. المتبقي للتحويل: ${formatCurrency(r.transferDue)}`
            : `${formatCurrency(r.walletDebited)} paid from the wallet. Left to transfer: ${formatCurrency(r.transferDue)}`
          : ar
            ? "تم الدفع من المحفظة"
            : "Paid from the wallet",
      );
      onDone();
    } catch (err: any) {
      // A refusal is final for this intent (next tap = new key); a network
      // failure keeps the key so the retry replays instead of paying twice.
      if (err?.response) payKey.current = null;
      toast.error(walletPayError(err, ar));
      const code = err?.response?.data?.code;
      if (code === "RECEIPT_PENDING_REVIEW" || code === "NOTHING_TO_PAY") onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-2 p-4 text-sm">
        {walletPaid > 0 && (
          <p className="text-muted-foreground">
            {ar ? `مدفوع من المحفظة: ${formatCurrency(walletPaid)}` : `Paid from the wallet: ${formatCurrency(walletPaid)}`}
          </p>
        )}
        {underReview && !canPay && due > 0 && (
          <p className="text-muted-foreground">
            {ar
              ? "إيصال التحويل قيد المراجعة. يمكنك الدفع من المحفظة إذا رُفض الإيصال."
              : "Your transfer receipt is under review. You can pay from the wallet if it is rejected."}
          </p>
        )}
        {canPay && (
          <>
            <p>{ar ? `رصيد محفظتك: ${formatCurrency(balance)}` : `Wallet balance: ${formatCurrency(balance)}`}</p>
            <Button type="button" variant="electric" className="w-full" onClick={onPay} disabled={busy}>
              <Wallet className="h-4 w-4" />
              {ar
                ? `ادفع ${formatCurrency(Math.min(balance, due))} من المحفظة`
                : `Pay ${formatCurrency(Math.min(balance, due))} from the wallet`}
            </Button>
            {!covers && (
              <p className="text-xs text-muted-foreground">
                {ar ? `والباقي (${formatCurrency(due - balance)}) بالتحويل البنكي.` : `The rest (${formatCurrency(due - balance)}) by bank transfer.`}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
