"use client";

/**
 * «ادفع من المحفظة» for a held order or a cabin deposit (docs/STORE.md "Wallet").
 * Pays as much of the amount still due as the wallet covers; the rest stays a
 * bank transfer. Hidden when the admin switched it off or the balance is 0.
 */

import { useEffect, useState } from "react";
import { Wallet } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function WalletPayCard({
  due,
  walletPaid = 0,
  pay,
  onDone,
}: {
  due: number;
  walletPaid?: number;
  pay: () => Promise<{ walletDebited: number; transferDue: number }>;
  onDone: () => void;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const [balance, setBalance] = useState(0);
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiClient.getWallet().then((w: { balance?: number }) => setBalance(Math.max(0, Number(w?.balance ?? 0)))).catch(() => setBalance(0));
    apiClient.getPaymentOptions().then((o) => setEnabled(o.walletEnabled !== false)).catch(() => undefined);
  }, []);

  if (!(due > 0) && !(walletPaid > 0)) return null;
  const canPay = enabled && balance > 0 && due > 0;
  if (!canPay && !(walletPaid > 0)) return null;
  const covers = balance >= due;

  const onPay = async () => {
    setBusy(true);
    try {
      const r = await pay();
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
      toast.error(err?.response?.data?.message || (ar ? "تعذّر الدفع من المحفظة" : "Could not pay from the wallet"));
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
