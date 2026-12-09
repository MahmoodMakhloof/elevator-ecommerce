"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Loader2, Receipt, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText, arabicSystemText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DateText,
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  Section,
} from "@/components/admin";

const CREDIT_REASONS = [
  { value: "CASHBACK", label: "استرداد نقدي (Cashback)" },
  { value: "COMPENSATION", label: "تعويض (Compensation)" },
  { value: "REFUND", label: "استرداد مبلغ (Refund)" },
  { value: "ADJUSTMENT", label: "تعديل (Adjustment)" },
];

const DEBIT_REASONS = [
  { value: "PENALTY_FAILED_DELIVERY", label: "غرامة فشل التسليم" },
  { value: "DEPOSIT_FORFEIT", label: "مصادرة وديعة" },
  { value: "ADJUSTMENT", label: "تعديل (Adjustment)" },
];

const txTypeLabel: Record<string, string> = {
  TOPUP: "شحن رصيد",
  CREDIT: "إضافة رصيد",
  DEBIT: "خصم رصيد",
  REFUND: "استرداد",
  PENALTY_FAILED_DELIVERY: "غرامة فشل التسليم",
  DEPOSIT_FORFEIT: "مصادرة وديعة",
  REFERRAL_REWARD: "مكافأة دعوة زميل",
  CASHBACK: "استرداد نقدي",
  COMPENSATION: "تعويض",
  ADJUSTMENT: "تعديل",
};

interface WalletTransaction {
  id: string;
  type: string;
  reason?: string | null;
  amount: number | string;
  balanceAfter: number | string;
  description?: string | null;
  createdAt: string;
}

interface CustomerWallet {
  summary?: { balance?: number | string; isInDebt?: boolean; currency?: string } | null;
  reconcile?: { consistent: boolean; cached: number | string; computed: number | string } | null;
  transactions?: WalletTransaction[] | null;
}

const TITLE = "تفاصيل المحفظة";
const BACK_HREF = "/dashboard/wallet";

export default function CustomerWalletPage() {
  const params = useParams();
  const userId = params.userId as string;

  const { data, error, loading, reload: fetchWallet } = useAsync(
    async () => (userId ? ((await apiClient.getCustomerWallet(userId)) as CustomerWallet | null) : null),
    [userId],
  );

  // A failed first load (or filter change) toasts as before and shows
  // ErrorState. A failed reload after a write keeps the previous figures on
  // screen, so the toast is the only signal that they may be stale.
  useEffect(() => {
    if (error) toast.error(data ? "تعذّر تحديث البيانات" : "تعذّر تحميل بيانات المحفظة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);
  const wallet = data ?? null;

  // Manual entry form
  const [entryType, setEntryType] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Reset reason when entry type changes
  useEffect(() => {
    setReason("");
  }, [entryType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const parsedAmount = parseFloat(amount);
    if (!amount || isNaN(parsedAmount) || parsedAmount <= 0) {
      toast.error("يرجى إدخال مبلغ صحيح أكبر من صفر");
      return;
    }
    if (!reason) {
      toast.error("يرجى اختيار سبب العملية");
      return;
    }
    if (!note.trim()) {
      toast.error("يرجى إدخال ملاحظة");
      return;
    }

    setSubmitting(true);
    try {
      const payload: { amount: number; reason: string; note: string; reference?: string } = {
        amount: parsedAmount,
        reason,
        note: note.trim(),
      };
      if (reference.trim()) {
        payload.reference = reference.trim();
      }

      const res = entryType === "CREDIT" ? await apiClient.creditWallet(userId, payload) : await apiClient.debitWallet(userId, payload);
      if (res?.pending) {
        // Above the approval threshold: a second admin approves it (Wallet → manual entries awaiting approval).
        toast.success("المبلغ أعلى من حد الاعتماد: أُرسل القيد إلى مشرف آخر للموافقة");
      } else {
        toast.success(entryType === "CREDIT" ? "تمت إضافة الرصيد بنجاح" : "تم خصم الرصيد بنجاح");
      }

      // Reset form
      setAmount("");
      setReason("");
      setNote("");
      setReference("");

      // Reload wallet
      fetchWallet();
    } catch (error) {
      toast.error(`تعذّر حفظ القيد: ${apiErrorText(error)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const header = (
    <PageHeader
      title={TITLE}
      description={
        <>
          معرّف العميل: <bdi dir="ltr">{userId}</bdi>
        </>
      }
      backHref={BACK_HREF}
    />
  );

  if (loading && !data) {
    return (
      <div>
        {header}
        <LoadingState variant="detail" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div>
        {header}
        <ErrorState error={error} onRetry={fetchWallet} />
      </div>
    );
  }

  if (!wallet) {
    return (
      <div>
        {header}
        <EmptyState
          icon={<Wallet />}
          title="لم يتم العثور على المحفظة"
          action={
            <Button asChild variant="outline">
              <Link href={BACK_HREF}>العودة إلى المحافظ</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const { summary, reconcile, transactions } = wallet;
  const isInDebt = summary?.isInDebt;
  const balance = summary?.balance ?? 0;

  const currentReasons = entryType === "CREDIT" ? CREDIT_REASONS : DEBIT_REASONS;

  return (
    <div className="flex flex-col gap-6">
      {header}

      {/* Balance */}
      <Section
        title="الرصيد الحالي"
        icon={isInDebt ? <TrendingDown className="text-destructive" /> : <TrendingUp className="text-success" />}
        className={cn("border-2", isInDebt ? "border-destructive/50" : "border-success/50")}
      >
        <p className={cn("text-4xl font-bold", isInDebt ? "text-destructive" : "text-success")}>
          <Money amount={balance} />
        </p>
        {isInDebt && <p className="mt-2 text-sm font-medium text-destructive">العميل في حالة مديونية</p>}
        {reconcile && !reconcile.consistent && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning-text"
          >
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span>
              تحذير: يوجد تباين في رصيد المحفظة (المخزَّن: <Money amount={reconcile.cached} decimals={2} /> / المحسوب:{" "}
              <Money amount={reconcile.computed} decimals={2} />)
            </span>
          </div>
        )}
      </Section>

      {/* Manual entry form */}
      <Section title="إضافة قيد يدوي">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Entry type toggle */}
          <div className="flex gap-2" role="group" aria-label="نوع القيد">
            <Button
              type="button"
              variant={entryType === "CREDIT" ? "default" : "outline"}
              onClick={() => setEntryType("CREDIT")}
              className="flex-1"
              aria-pressed={entryType === "CREDIT"}
            >
              <TrendingUp aria-hidden="true" />
              إضافة رصيد
            </Button>
            <Button
              type="button"
              variant={entryType === "DEBIT" ? "destructive" : "outline"}
              onClick={() => setEntryType("DEBIT")}
              className="flex-1"
              aria-pressed={entryType === "DEBIT"}
            >
              <TrendingDown aria-hidden="true" />
              خصم رصيد
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Amount */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="amount">المبلغ (جنيه مصري) *</Label>
              <Input
                id="amount"
                type="number"
                inputMode="decimal"
                dir="ltr"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                required
              />
            </div>

            {/* Reason */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reason">السبب *</Label>
              <Select value={reason} onValueChange={setReason} required>
                <SelectTrigger id="reason" className="w-full">
                  <SelectValue placeholder="اختر السبب" />
                </SelectTrigger>
                <SelectContent>
                  {currentReasons.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Note */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="note">ملاحظة *</Label>
            <Input
              id="note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="أدخل ملاحظة توضيحية..."
              required
            />
          </div>

          {/* Reference (optional) */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reference">رقم المرجع (اختياري)</Label>
            <Input
              id="reference"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="رقم الطلب أو أي مرجع..."
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={submitting} variant={entryType === "DEBIT" ? "destructive" : "default"}>
              {submitting ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  جارٍ الحفظ...
                </>
              ) : entryType === "CREDIT" ? (
                "إضافة رصيد"
              ) : (
                "خصم رصيد"
              )}
            </Button>
          </div>
        </form>
      </Section>

      {/* Transaction history */}
      <Section
        title={
          <>
            سجل المعاملات (<span className="numeric">{formatNumber(transactions?.length || 0)}</span>)
          </>
        }
        icon={<Receipt />}
      >
        {!transactions || transactions.length === 0 ? (
          <EmptyState compact icon={<Receipt />} title="لا توجد معاملات بعد" />
        ) : (
          <ul className="flex flex-col gap-3">
            {transactions.map((tx) => {
              // amount is always a positive magnitude; direction comes from type.
              // Display unchanged: credits get "+", debits show the magnitude in red.
              const isCredit = tx.type === "CREDIT";
              return (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-4 rounded-md border border-border p-3 hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="shrink-0 text-xs">
                        {txTypeLabel[tx.type] || (tx.reason ? txTypeLabel[tx.reason] : undefined) || tx.reason || tx.type}
                      </Badge>
                      {tx.description && (
                        <p className="truncate text-sm text-muted-foreground">{arabicSystemText(tx.description)}</p>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      <DateText value={tx.createdAt} withTime fallback="" />
                    </p>
                  </div>
                  <div className="shrink-0 text-end">
                    <p className={cn("text-base font-bold", isCredit ? "text-success" : "text-destructive")}>
                      <Money amount={tx.amount} signed={isCredit} />
                    </p>
                    <p className="text-xs text-muted-foreground">
                      الرصيد: <Money amount={tx.balanceAfter} />
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
