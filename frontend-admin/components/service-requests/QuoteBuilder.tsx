"use client";

import { useEffect, useMemo, useState } from "react";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { FileText, Loader2, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { formatMoney } from "@/lib/format/format";
import { ServiceRequest } from "@/lib/service-requests";

interface DraftLine {
  description: string;
  quantity: string;
  unitPrice: string;
}

const EMPTY_LINE: DraftLine = { description: "", quantity: "1", unitPrice: "" };

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return fallback;
}

function todayPlusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Rounds like Prisma.Decimal's ROUND_HALF_UP to 2 places — the same rounding
 * mode backend/src/service-requests/service-quote.util.ts uses. A small
 * epsilon nudge guards against binary float noise (e.g. 1.005 landing as
 * 1.00499999999999...) for realistic money inputs; this is a live preview
 * only, the server's saved numbers are authoritative.
 */
function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

interface PreviewLine {
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface QuotePreview {
  lines: PreviewLine[];
  subtotal: number;
  inspectionCredit: number;
  total: number;
  depositAmount: number;
}

/**
 * Local mirror of computeServiceQuote (backend/src/service-requests/
 * service-quote.util.ts): subtotal of quantity*unitPrice per line, credit is
 * min(inspectionFee, subtotal), total is subtotal minus the credit (never
 * negative), deposit is total * pct / 100 — all rounded half-up to 2 places.
 */
function previewQuote(lines: DraftLine[], inspectionFee: number, depositPercent: number): QuotePreview {
  const priced: PreviewLine[] = lines.map((l) => {
    const quantity = Number(l.quantity) || 0;
    const unitPrice = Number(l.unitPrice) || 0;
    return { description: l.description, quantity, unitPrice, lineTotal: round2(quantity * unitPrice) };
  });
  const subtotal = round2(priced.reduce((acc, l) => acc + l.lineTotal, 0));
  const fee = round2(inspectionFee);
  const inspectionCredit = Math.min(fee, subtotal);
  const total = round2(subtotal - inspectionCredit);
  const pct = Number(depositPercent) || 0;
  const depositAmount = round2((total * pct) / 100);
  return { lines: priced, subtotal, inspectionCredit, total, depositAmount };
}

export function QuoteBuilder({ request, onSaved }: { request: ServiceRequest; onSaved: () => void }) {
  const existing = request.quote;
  const isMaintenanceContract = request.type === "MAINTENANCE_CONTRACT";

  const [lines, setLines] = useState<DraftLine[]>(
    existing && existing.lines.length > 0
      ? existing.lines.map((l) => ({
          description: l.description,
          quantity: String(l.quantity),
          unitPrice: String(l.unitPrice),
        }))
      : [EMPTY_LINE],
  );
  const [depositPercent, setDepositPercent] = useState<string>(
    existing ? String(existing.depositPercent) : "",
  );
  const [validUntil, setValidUntil] = useState<string>(
    existing ? existing.validUntil.slice(0, 10) : todayPlusDays(14),
  );
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [contractMonths, setContractMonths] = useState<string>(
    existing?.contractMonths ? String(existing.contractMonths) : "",
  );
  const [visitsPerMonth, setVisitsPerMonth] = useState<string>(
    existing?.visitsPerMonth ? String(existing.visitsPerMonth) : "",
  );
  const [saving, setSaving] = useState(false);

  // The default deposit percent comes from settings — only fetch/prefill it
  // when there's no quote yet to prefill from.
  useEffect(() => {
    if (existing) return;
    let active = true;
    apiClient
      .get("/public/services/config")
      .then((config: { depositPercent?: number }) => {
        if (active && config?.depositPercent != null) {
          setDepositPercent((prev) => (prev === "" ? String(config.depositPercent) : prev));
        }
      })
      .catch(() => {
        /* keep the empty default — the admin can still type a value */
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const preview = useMemo(
    () => previewQuote(lines, request.inspectionFee, Number(depositPercent) || 0),
    [lines, request.inspectionFee, depositPercent],
  );

  const updateLine = (index: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  };

  const addLine = () => setLines((prev) => [...prev, { ...EMPTY_LINE }]);
  const removeLine = (index: number) => setLines((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));

  const handleSubmit = async () => {
    // Validate rather than filter: a line with a blank description must
    // block submission, not silently vanish — the preview above is computed
    // from the same `lines` array, so dropping a line here would publish a
    // total lower than what the admin just saw and approved.
    const cleanLines = lines.map((l) => ({
      description: l.description.trim(),
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
    }));

    if (cleanLines.length === 0) {
      toast.error("أضف بندًا واحدًا على الأقل");
      return;
    }
    if (cleanLines.some((l) => !l.description)) {
      toast.error("كل بند لازم يكون ليه وصف");
      return;
    }
    if (cleanLines.some((l) => !(l.quantity > 0))) {
      toast.error("الكمية يجب أن تكون أكبر من صفر لكل بند");
      return;
    }
    if (cleanLines.some((l) => !(l.unitPrice >= 0))) {
      toast.error("سعر الوحدة لا يمكن أن يكون سالبًا");
      return;
    }
    if (!depositPercent.trim()) {
      toast.error("أدخل نسبة المقدم");
      return;
    }
    const pct = Number(depositPercent);
    if (!Number.isFinite(pct) || !(pct >= 0 && pct <= 100)) {
      toast.error("نسبة المقدم يجب أن تكون بين 0 و100");
      return;
    }
    if (!validUntil) {
      toast.error("اختر تاريخ صلاحية العرض");
      return;
    }
    const validUntilIso = new Date(`${validUntil}T23:59:59`).toISOString();
    if (new Date(validUntilIso).getTime() <= Date.now()) {
      toast.error("تاريخ الصلاحية يجب أن يكون في المستقبل");
      return;
    }

    setSaving(true);
    try {
      await apiClient.upsertServiceQuote(request.id, {
        lines: cleanLines,
        depositPercent: pct,
        validUntil: validUntilIso,
        notes: notes.trim() || undefined,
        ...(isMaintenanceContract
          ? {
              contractMonths: contractMonths ? Number(contractMonths) : undefined,
              visitsPerMonth: visitsPerMonth ? Number(visitsPerMonth) : undefined,
            }
          : {}),
      });
      toast.success(existing ? "تم تحديث عرض السعر" : "تم نشر عرض السعر");
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, "تعذّر حفظ عرض السعر"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4" /> عرض السعر
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-3">
          {lines.map((line, i) => (
            <div key={i} className="grid grid-cols-12 items-end gap-2">
              <div className="col-span-6 space-y-1">
                {i === 0 && <Label className="text-xs">الوصف</Label>}
                <Input
                  value={line.description}
                  onChange={(e) => updateLine(i, { description: e.target.value })}
                  placeholder="مثال: توريد وتركيب أسانسير كامل"
                  disabled={saving}
                />
              </div>
              <div className="col-span-2 space-y-1">
                {i === 0 && <Label className="text-xs">الكمية</Label>}
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={line.quantity}
                  onChange={(e) => updateLine(i, { quantity: e.target.value })}
                  disabled={saving}
                />
              </div>
              <div className="col-span-3 space-y-1">
                {i === 0 && <Label className="text-xs">سعر الوحدة</Label>}
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={line.unitPrice}
                  onChange={(e) => updateLine(i, { unitPrice: e.target.value })}
                  disabled={saving}
                />
              </div>
              <div className="col-span-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => removeLine(i)}
                  disabled={saving || lines.length <= 1}
                  aria-label={`حذف البند ${i + 1}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={addLine} disabled={saving}>
            <Plus className="h-4 w-4" /> إضافة بند
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="depositPercent">نسبة المقدم (%)</Label>
            <Input
              id="depositPercent"
              type="number"
              min={0}
              max={100}
              step="any"
              value={depositPercent}
              onChange={(e) => setDepositPercent(e.target.value)}
              disabled={saving}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="validUntil">صالح حتى</Label>
            <Input
              id="validUntil"
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              disabled={saving}
            />
          </div>
        </div>

        {isMaintenanceContract && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="contractMonths">مدة العقد (بالشهور)</Label>
              <Input
                id="contractMonths"
                type="number"
                min={1}
                max={60}
                value={contractMonths}
                onChange={(e) => setContractMonths(e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="visitsPerMonth">عدد الزيارات شهريًا</Label>
              <Input
                id="visitsPerMonth"
                type="number"
                min={1}
                max={8}
                value={visitsPerMonth}
                onChange={(e) => setVisitsPerMonth(e.target.value)}
                disabled={saving}
              />
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="notes">ملاحظات (اختياري)</Label>
          <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} disabled={saving} />
        </div>

        <div className="space-y-1.5 rounded-md border border-border bg-muted p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">الإجمالي</span>
            <span className="font-medium tabular-nums">{formatMoney(preview.subtotal)}</span>
          </div>
          <div className="flex justify-between text-success">
            <span>خصم المعاينة</span>
            <span className="font-medium tabular-nums">−{formatMoney(preview.inspectionCredit)}</span>
          </div>
          <div className="flex justify-between border-t border-border pt-1.5 text-base font-semibold">
            <span>الصافي</span>
            <span className="tabular-nums">{formatMoney(preview.total)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>المقدم ({depositPercent || 0}%)</span>
            <span className="font-medium tabular-nums">{formatMoney(preview.depositAmount)}</span>
          </div>
        </div>

        <Button onClick={handleSubmit} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {existing ? "تحديث العرض" : "نشر العرض"}
        </Button>
      </CardContent>
    </Card>
  );
}
