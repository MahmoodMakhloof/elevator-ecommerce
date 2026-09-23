"use client";

import { useEffect, useState } from "react";
import { apiClient, type SupplierPayable } from "@/lib/api/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { formatCurrency } from "@/lib/utils";
import { Loader2, RefreshCw, Send } from "lucide-react";
import { toast } from "react-hot-toast";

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
 */
export default function SupplierPayoutsPage() {
  const [rows, setRows] = useState<SupplierPayable[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<SupplierPayable | null>(null);
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [method, setMethod] = useState("BANK_TRANSFER");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setRows(await apiClient.getSupplierPayables());
    } catch {
      toast.error("تعذر تحميل مستحقات الموردين");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openDialog = (row: SupplierPayable) => {
    setSelected(row);
    setAmount(String(row.payableNow));
    setReference("");
    setMethod("BANK_TRANSFER");
    setNotes("");
  };

  const submit = async () => {
    if (!selected) return;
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
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "تعذر تسجيل التحويل");
    } finally {
      setSaving(false);
    }
  };

  const total = rows.reduce((sum, r) => sum + r.payableNow, 0);

  return (
    <div dir="rtl" className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">مستحقات الموردين</h1>
          <p className="text-sm text-muted-foreground">
            مبالغ تحتفظ بها المنصة لصالح الموردين (عربون أو دفع مسبق لطلبات مسلَّمة) بعد خصم مستحقات المنصة.
          </p>
        </div>
        <Button variant="outline" size="icon" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>المطلوب تحويله ({rows.length})</CardTitle>
          <CardDescription>الإجمالي: {formatCurrency(total)}</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              جارٍ التحميل...
            </div>
          ) : rows.length === 0 ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              لا توجد مستحقات للموردين حالياً
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>المورد</TableHead>
                    <TableHead>المستحق له الآن</TableHead>
                    <TableHead>عربون كبائن قيد التسوية</TableHead>
                    <TableHead>آخر تحويل</TableHead>
                    <TableHead>الإجراء</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.traderId}>
                      <TableCell>
                        <div className="font-medium">{row.companyName}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.phone || row.email || "—"}
                        </div>
                        {row.isCabinManufacturer && (
                          <Badge variant="secondary" className="mt-1">مصنع كبائن</Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold">
                        {formatCurrency(row.payableNow)}
                      </TableCell>
                      <TableCell>
                        {row.cabinEscrowPending > 0 ? formatCurrency(row.cabinEscrowPending) : "—"}
                      </TableCell>
                      <TableCell>
                        {row.lastPayout ? (
                          <div className="text-sm">
                            {formatCurrency(row.lastPayout.amount)}
                            <div className="text-xs text-muted-foreground">
                              {new Date(row.lastPayout.date).toLocaleDateString("ar-EG")}
                              {row.lastPayout.reference ? ` — ${row.lastPayout.reference}` : ""}
                            </div>
                          </div>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>
                        <Button size="sm" onClick={() => openDialog(row)}>
                          <Send className="me-2 h-4 w-4" />
                          تسجيل تحويل
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تسجيل تحويل للمورد</DialogTitle>
            <DialogDescription>
              {selected?.companyName} — المستحق الآن {formatCurrency(selected?.payableNow ?? 0)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="payout-amount">المبلغ المحوَّل</Label>
              <Input
                id="payout-amount"
                type="number"
                min={0}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="payout-reference">مرجع التحويل</Label>
              <Input
                id="payout-reference"
                placeholder="رقم العملية البنكية / إنستاباي"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
            <div className="space-y-2">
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
            <div className="space-y-2">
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
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  جارٍ التسجيل...
                </>
              ) : (
                "تسجيل التحويل"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
