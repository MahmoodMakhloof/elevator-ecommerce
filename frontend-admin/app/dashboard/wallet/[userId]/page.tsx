"use client";

import { arabicSystemText } from "@/lib/i18n";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Loader2,
  ArrowLeft,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { formatCurrency, formatDate } from "@/lib/utils";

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
  CASHBACK: "استرداد نقدي",
  COMPENSATION: "تعويض",
  ADJUSTMENT: "تعديل",
};

export default function CustomerWalletPage() {
  const params = useParams();
  const userId = params.userId as string;

  const [wallet, setWallet] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Manual entry form
  const [entryType, setEntryType] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchWallet = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getCustomerWallet(userId);
      setWallet(data);
    } catch (error) {
      console.error("Error fetching wallet:", error);
      toast.error("فشل تحميل بيانات المحفظة");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userId) {
      fetchWallet();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Reset reason when entry type changes
  useEffect(() => {
    setReason("");
  }, [entryType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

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

      if (entryType === "CREDIT") {
        await apiClient.creditWallet(userId, payload);
        toast.success("تمت إضافة الرصيد بنجاح");
      } else {
        await apiClient.debitWallet(userId, payload);
        toast.success("تم خصم الرصيد بنجاح");
      }

      // Reset form
      setAmount("");
      setReason("");
      setNote("");
      setReference("");

      // Reload wallet
      fetchWallet();
    } catch (error: any) {
      const msg =
        error?.response?.data?.message || error?.message || "فشلت العملية";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!wallet) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">لم يتم العثور على المحفظة</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard/wallet">العودة إلى المحافظ</Link>
        </Button>
      </div>
    );
  }

  const { summary, reconcile, transactions } = wallet;
  const isInDebt = summary?.isInDebt;
  const balance = summary?.balance ?? 0;
  const currency = summary?.currency || "EGP";

  const currentReasons = entryType === "CREDIT" ? CREDIT_REASONS : DEBIT_REASONS;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/wallet">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">تفاصيل المحفظة</h1>
          <p className="text-muted-foreground mt-1">معرّف العميل: {userId}</p>
        </div>
      </div>

      {/* Balance card */}
      <Card
        className={`border-2 shadow-lg ${
          isInDebt ? "border-red-400" : "border-green-400"
        }`}
      >
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {isInDebt ? (
              <TrendingDown className="h-5 w-5 text-red-500" />
            ) : (
              <TrendingUp className="h-5 w-5 text-green-500" />
            )}
            الرصيد الحالي
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p
            className={`text-4xl font-bold ${
              isInDebt ? "text-red-600" : "text-green-600"
            }`}
          >
            {formatCurrency(balance, currency)}
          </p>
          {isInDebt && (
            <p className="text-sm text-red-500 mt-2 font-medium">
              العميل في حالة مديونية
            </p>
          )}
          {reconcile && !reconcile.consistent && (
            <div className="mt-3 flex items-center gap-2 rounded-md border border-yellow-400 bg-yellow-50 px-3 py-2 text-sm text-yellow-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                تحذير: يوجد تباين في رصيد المحفظة (المخزَّن:{" "}
                {formatCurrency(reconcile.cached, currency)} / المحسوب:{" "}
                {formatCurrency(reconcile.computed, currency)})
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Manual entry form */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>إضافة قيد يدوي</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Entry type toggle */}
            <div className="flex gap-2">
              <Button
                type="button"
                variant={entryType === "CREDIT" ? "default" : "outline"}
                onClick={() => setEntryType("CREDIT")}
                className="flex-1"
              >
                <TrendingUp className="h-4 w-4 me-2" />
                إضافة رصيد
              </Button>
              <Button
                type="button"
                variant={entryType === "DEBIT" ? "destructive" : "outline"}
                onClick={() => setEntryType("DEBIT")}
                className="flex-1"
              >
                <TrendingDown className="h-4 w-4 me-2" />
                خصم رصيد
              </Button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {/* Amount */}
              <div className="space-y-2">
                <Label htmlFor="amount">المبلغ (جنيه مصري) *</Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  required
                />
              </div>

              {/* Reason */}
              <div className="space-y-2">
                <Label htmlFor="reason">السبب *</Label>
                <Select value={reason} onValueChange={setReason} required>
                  <SelectTrigger id="reason">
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
            <div className="space-y-2">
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
            <div className="space-y-2">
              <Label htmlFor="reference">رقم المرجع (اختياري)</Label>
              <Input
                id="reference"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="رقم الطلب أو أي مرجع..."
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                disabled={submitting}
                variant={entryType === "DEBIT" ? "destructive" : "default"}
              >
                {submitting ? (
                  <>
                    <Loader2 className="me-2 h-4 w-4 animate-spin" />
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
        </CardContent>
      </Card>

      {/* Transaction history */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>سجل المعاملات ({transactions?.length || 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {!transactions || transactions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              لا توجد معاملات بعد
            </div>
          ) : (
            <div className="space-y-3">
              {transactions.map((tx: any) => {
                // amount is always a positive magnitude; direction comes from type.
                const isCredit = tx.type === "CREDIT";
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-xs shrink-0">
                          {txTypeLabel[tx.type] || txTypeLabel[tx.reason] || tx.reason || tx.type}
                        </Badge>
                        {tx.description && (
                          <p className="text-sm text-muted-foreground truncate">
                            {arabicSystemText(tx.description)}
                          </p>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {formatDate(tx.createdAt)}
                      </p>
                    </div>
                    <div className="text-end shrink-0 ms-4">
                      <p
                        className={`font-bold text-base ${
                          isCredit ? "text-green-600" : "text-red-600"
                        }`}
                      >
                        {isCredit ? "+" : ""}
                        {formatCurrency(tx.amount, currency)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        الرصيد: {formatCurrency(tx.balanceAfter, currency)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
