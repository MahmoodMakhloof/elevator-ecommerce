"use client";

import { useState, useEffect } from "react";
import { Banknote, CheckCircle2, Clock, HandCoins, Hourglass, Loader2, RefreshCw, Send } from "lucide-react";
import { toast } from "react-hot-toast";

import {
  apiClient,
  type SupplierPayable,
  type SupplierPendingRelease,
} from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DateText,
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  StatCard,
  useConfirm,
} from "@/components/admin";

const METHODS: Array<{ value: string; label: string }> = [
  { value: "BANK_TRANSFER", label: "تحويل بنكي" },
  { value: "INSTAPAY", label: "إنستاباي" },
  { value: "WALLET", label: "محفظة إلكترونية" },
  { value: "CASH", label: "نقداً" },
  { value: "OTHER", label: "أخرى" },
];

/**
 * Money the platform holds for suppliers (confirmed deposits and prepayments on
 * delivered orders, net of their dues). Recording a payout nets any open dues
 * out of it on the server; cabin deposits are settled per order elsewhere.
 *
 * Held money on a delivery the supplier reported itself is not payable until
 * the customer acknowledges it, an admin confirms it here, or the hold window
 * passes — it is listed with its orders so the admin can confirm them.
 */
export default function SupplierPayoutsPage() {
  const { data, error, loading, refreshing, reload } = useAsync(
    async () => ((await apiClient.getSupplierPayables()) as SupplierPayable[] | null) ?? [],
    [],
  );

  // A failed first load (or filter change) toasts as before and shows
  // ErrorState. A failed reload after a write keeps the previous figures on
  // screen, so the toast is the only signal that they may be stale.
  useEffect(() => {
    if (error) toast.error(data ? "تعذّر تحديث البيانات" : "تعذّر تحميل مستحقات الموردين");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);
  const rows = data ?? [];
  const [selected, setSelected] = useState<SupplierPayable | null>(null);
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [method, setMethod] = useState("BANK_TRANSFER");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  const openDialog = (row: SupplierPayable) => {
    setSelected(row);
    setAmount(String(row.payableNow));
    setReference("");
    setMethod("BANK_TRANSFER");
    setNotes("");
  };

  const submit = async () => {
    if (!selected || saving) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("أدخل مبلغاً صحيحاً");
      return;
    }
    if (value > selected.payableNow + 0.01) {
      toast.error("المبلغ أكبر من المستحق للمورد");
      return;
    }
    if (!reference.trim()) {
      toast.error("أدخل مرجع التحويل");
      return;
    }
    setSaving(true);
    try {
      const result = await apiClient.recordSupplierPayout(selected.traderId, {
        amount: value,
        reference: reference.trim(),
        method,
        notes: notes.trim() || undefined,
      });
      toast.success(
        result?.alreadyRecorded
          ? "هذا التحويل مسجّل من قبل"
          : "تم تسجيل التحويل للمورد"
      );
      setSelected(null);
      await reload();
    } catch (error) {
      toast.error(`تعذّر تسجيل التحويل: ${apiErrorText(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelivery = async (row: SupplierPayable, item: SupplierPendingRelease) => {
    if (confirmingId) return;
    const { confirmed, reason } = await confirm({
      title: "تأكيد استلام الطلب",
      description: (
        <span className="flex flex-col gap-2">
          <span>
            المورد هو من سجّل التسليم، لذلك يبقى المبلغ محجوزاً حتى يؤكد العميل الاستلام أو تمر مدة
            الحجز. أكّد فقط بعد التحقق من وصول الطلب للعميل.
          </span>
          <span className="font-medium text-foreground">
            <bdi dir="auto">{row.companyName}</bdi> — طلب{" "}
            <bdi dir="ltr">{item.orderNumber ?? "—"}</bdi> — <Money amount={item.amount} />
          </span>
        </span>
      ),
      withReason: true,
      reasonRequired: true,
      reasonLabel: "كيف تم التأكد؟",
      reasonPlaceholder: "مثال: تم الاتصال بالعميل وأكد الاستلام",
      confirmLabel: "تأكيد الاستلام",
    });
    if (!confirmed || !reason) return;
    setConfirmingId(item.subOrderId);
    try {
      await apiClient.adminConfirmSubOrderDelivery(item.subOrderId, reason);
      toast.success("تم تأكيد الاستلام وأصبح المبلغ متاحاً للتحويل");
      await reload();
    } catch (error) {
      toast.error(`تعذّر تأكيد الاستلام: ${apiErrorText(error)}`);
    } finally {
      setConfirmingId(null);
    }
  };

  const total = rows.reduce((sum, r) => sum + r.payableNow, 0);
  const totalPending = rows.reduce((sum, r) => sum + (r.heldPendingDeliveryAck ?? 0), 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="مستحقات الموردين"
        description="مبالغ تحتفظ بها المنصة لصالح الموردين (عربون أو دفع مسبق لطلبات مسلَّمة) بعد خصم مستحقات المنصة"
        actions={
          <Button variant="outline" onClick={() => void reload()} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : undefined} aria-hidden="true" />
            تحديث
          </Button>
        }
      />

      {loading && !data ? (
        <div className="flex flex-col gap-6">
          <LoadingState variant="cards" count={2} />
          <LoadingState variant="table" />
        </div>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <div className={cn("grid grid-cols-2 gap-4", totalPending > 0 ? "md:max-w-3xl md:grid-cols-3" : "md:max-w-xl")}>
            <StatCard
              label="المطلوب تحويله"
              value={formatNumber(rows.length)}
              hint="عدد الموردين"
              icon={<HandCoins />}
              tone="warning"
            />
            <StatCard
              label="المتاح للتحويل الآن"
              value={<Money amount={total} />}
              icon={<Banknote />}
              tone="warning"
              emphasis
            />
            {totalPending > 0 && (
              <StatCard
                label="في انتظار تأكيد الاستلام"
                value={<Money amount={totalPending} />}
                icon={<Hourglass />}
              />
            )}
          </div>

          <ResponsiveTable
            data={rows}
            getRowKey={(row) => row.traderId}
            empty={
              <EmptyState
                icon={<HandCoins />}
                title="لا توجد مستحقات للموردين حالياً"
                description="تظهر هنا المبالغ المحفوظة لصالح الموردين بعد تسليم طلباتهم."
              />
            }
            columns={[
              {
                key: "supplier",
                header: "المورد",
                cell: (row) => (
                  <div className="flex flex-col items-start gap-0.5">
                    <span dir="auto" className="text-start font-medium text-foreground">{row.companyName}</span>
                    <bdi dir="ltr" className="text-xs text-muted-foreground">
                      {row.phone || row.email || "—"}
                    </bdi>
                    {row.isCabinManufacturer && (
                      <Badge variant="secondary" className="mt-1">
                        مصنع كبائن
                      </Badge>
                    )}
                  </div>
                ),
                mobile: "title",
              },
              {
                key: "payable",
                header: "المستحق له الآن",
                cell: (row) => <Money amount={row.payableNow} className="font-semibold" />,
                className: "text-end",
              },
              {
                key: "pending",
                header: "في انتظار تأكيد الاستلام",
                cell: (row) =>
                  row.pendingRelease?.length ? (
                    <div className="flex flex-col gap-2">
                      {row.pendingRelease.map((item) => (
                        <div key={item.subOrderId} className="flex flex-wrap items-center gap-2 text-sm">
                          <bdi dir="ltr" className="font-mono text-xs">
                            {item.orderNumber ?? "—"}
                          </bdi>
                          <Money amount={item.amount} className="font-semibold" />
                          {item.releasesAt && (
                            <span className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="size-3" aria-hidden="true" />
                              يُتاح تلقائياً <DateText value={item.releasesAt} />
                            </span>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void confirmDelivery(row, item)}
                            disabled={refreshing || confirmingId !== null}
                          >
                            {confirmingId === item.subOrderId ? (
                              <Loader2 className="animate-spin" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 aria-hidden="true" />
                            )}
                            تأكيد الاستلام
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    "—"
                  ),
              },
              {
                key: "escrow",
                header: "عربون كبائن قيد التسوية",
                cell: (row) => (row.cabinEscrowPending > 0 ? <Money amount={row.cabinEscrowPending} /> : "—"),
                className: "text-end",
              },
              {
                key: "last",
                header: "آخر تحويل",
                cell: (row) =>
                  row.lastPayout ? (
                    <div className="text-sm">
                      <Money amount={row.lastPayout.amount} />
                      <div className="text-xs text-muted-foreground">
                        <DateText value={row.lastPayout.date} />
                        {row.lastPayout.reference ? (
                          <>
                            {" — "}
                            <bdi dir="ltr">{row.lastPayout.reference}</bdi>
                          </>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    "—"
                  ),
              },
              {
                key: "action",
                header: "الإجراء",
                cell: (row) => (
                  <Button
                    size="sm"
                    onClick={() => openDialog(row)}
                    disabled={refreshing || row.payableNow <= 0}
                    title={
                      row.payableNow <= 0
                        ? "أكّد استلام الطلبات أولاً ليصبح المبلغ متاحاً للتحويل"
                        : undefined
                    }
                  >
                    <Send aria-hidden="true" />
                    تسجيل تحويل
                  </Button>
                ),
              },
            ]}
          />
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تسجيل تحويل للمورد</DialogTitle>
            <DialogDescription>
              {selected?.companyName} — المستحق الآن <Money amount={selected?.payableNow ?? 0} decimals={2} />
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="payout-amount">المبلغ المحوَّل</Label>
              <Input
                id="payout-amount"
                type="number"
                inputMode="decimal"
                dir="ltr"
                min={0}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="payout-reference">مرجع التحويل</Label>
              <Input
                id="payout-reference"
                placeholder="رقم العملية البنكية / إنستاباي"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>طريقة التحويل</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {METHODS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="payout-notes">ملاحظات (اختياري)</Label>
              <Textarea
                id="payout-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelected(null)} disabled={saving}>
              إلغاء
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  جارٍ التسجيل...
                </>
              ) : (
                "تسجيل التحويل"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {confirmDialog}
    </div>
  );
}
