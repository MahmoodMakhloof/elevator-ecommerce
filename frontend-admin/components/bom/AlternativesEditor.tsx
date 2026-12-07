"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { BomAlternative, SpecCondition, SpecOp } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

export interface CategoryOption { id: string; label: string }
interface BrandOption { id: string; name: string; nameAr?: string | null }

const OPS: { value: SpecOp; label: string }[] = [
  { value: "eq", label: "=" },
  { value: "gte", label: "≥" },
  { value: "lte", label: "≤" },
  { value: "in", label: "أحد القيم" },
];

type SpecValue = SpecCondition["value"];

const formatSpecValue = (v: SpecValue) => (Array.isArray(v) ? v.join("، ") : String(v ?? ""));

const parseSpecValue = (raw: string, op: SpecOp): SpecValue =>
  op === "in"
    ? raw.split(/[,،]/).map((x) => x.trim()).filter(Boolean)
    : /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;

/**
 * Keeps the typed text locally so a trailing separator survives while typing an
 * "in" list; the list is parsed on blur. Scalar ops are coerced per keystroke.
 */
function SpecValueInput({ op, value, onChange }: { op: SpecOp; value: SpecValue; onChange: (v: SpecValue) => void }) {
  const [raw, setRaw] = useState(() => formatSpecValue(value));
  const external = JSON.stringify(value);
  useEffect(() => {
    // Resync only when the value changed from outside (op switch, row removed).
    if (JSON.stringify(parseSpecValue(raw, op)) !== external) setRaw(formatSpecValue(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [external, op]);
  return (
    <Input placeholder={op === "in" ? "قيم مفصولة بفاصلة" : "القيمة أو =requiredHp"}
      value={raw}
      onChange={(e) => {
        setRaw(e.target.value);
        if (op !== "in") onChange(parseSpecValue(e.target.value, op));
      }}
      onBlur={() => {
        if (op === "in") onChange(parseSpecValue(raw, op));
      }} />
  );
}

function Preview({ alt }: { alt: BomAlternative }) {
  const [state, setState] = useState<{ matchCount: number; suppliedCount: number } | null>(null);
  const key = JSON.stringify(alt);
  useEffect(() => {
    if (!alt.categoryId) return setState(null);
    const t = setTimeout(() => {
      apiClient.previewBomAlternative(alt).then(setState).catch(() => setState(null));
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!state) return null;
  return (
    <Badge variant={state.matchCount === 0 ? "destructive" : "secondary"}>
      يطابق {state.matchCount} صنف · {state.suppliedCount} عليه مورد
    </Badge>
  );
}

/**
 * Prepares alternatives for saving: drops alternatives without a category
 * (counted so the page can warn) and spec rows whose key is blank (a half-typed
 * row would otherwise fail the whole save with "اسم المواصفة مطلوب").
 */
export function cleanAlternatives(alts: BomAlternative[]): { alternatives: BomAlternative[]; droppedNoCategory: number } {
  const kept = alts.filter((a) => a.categoryId);
  return {
    droppedNoCategory: alts.length - kept.length,
    alternatives: kept.map((a) =>
      a.specs ? { ...a, specs: a.specs.filter((c) => (c.key ?? "").trim()) } : a,
    ),
  };
}

export function AlternativesEditor({
  value,
  onChange,
  categories,
  brands,
}: {
  value: BomAlternative[];
  onChange: (v: BomAlternative[]) => void;
  categories: CategoryOption[];
  brands: BrandOption[];
}) {
  const update = (i: number, patch: Partial<BomAlternative>) =>
    onChange(value.map((a, idx) => (idx === i ? { ...a, ...patch } : a)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const updateSpec = (i: number, s: number, patch: Partial<SpecCondition>) =>
    update(i, { specs: (value[i].specs ?? []).map((c, k) => (k === s ? { ...c, ...patch } : c)) });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label>البدائل (بالترتيب — إذا لم يتوفر الأول يؤخذ الذي بعده)</Label>
        <Button type="button" size="sm" variant="outline" className="gap-1"
          onClick={() => onChange([...value, { categoryId: "" }])}>
          <Plus className="h-4 w-4" /> بديل
        </Button>
      </div>

      {value.map((alt, i) => (
        <div key={i} className="rounded-lg border border-border/60 p-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{i + 1}</Badge>
            <Input className="h-10 max-w-[220px]" placeholder="اسم البديل (مثلاً: إيطالي)"
              value={alt.label ?? ""} onChange={(e) => update(i, { label: e.target.value || undefined })} />
            <Preview alt={alt} />
            <div className="ms-auto flex gap-1">
              <Button type="button" size="icon" variant="ghost" onClick={() => move(i, -1)} aria-label="لفوق"><ArrowUp className="h-4 w-4" /></Button>
              <Button type="button" size="icon" variant="ghost" onClick={() => move(i, 1)} aria-label="لتحت"><ArrowDown className="h-4 w-4" /></Button>
              <Button type="button" size="icon" variant="ghost" onClick={() => onChange(value.filter((_, k) => k !== i))} aria-label="حذف"><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">القسم</Label>
              <Select value={alt.categoryId} onValueChange={(v) => update(i, { categoryId: v })}>
                <SelectTrigger><SelectValue placeholder="اختر القسم" /></SelectTrigger>
                <SelectContent>
                  {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">شرط (اختياري)</Label>
              <Input className="font-mono" dir="ltr" placeholder="machineType == 'GEARED'"
                value={alt.when ?? ""} onChange={(e) => update(i, { when: e.target.value || undefined })} />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">الماركات (اختياري — أي واحدة منهم)</Label>
            <div className="flex flex-wrap gap-1">
              {brands.map((b) => {
                const on = alt.brandIds?.includes(b.id) ?? false;
                return (
                  <Badge key={b.id} variant={on ? "default" : "outline"} className="cursor-pointer"
                    onClick={() => update(i, {
                      brandIds: on ? alt.brandIds!.filter((x) => x !== b.id) : [...(alt.brandIds ?? []), b.id],
                    })}>
                    {b.nameAr || b.name}
                  </Badge>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs">المواصفات (يجب تحقق كلها)</Label>
              <Button type="button" size="sm" variant="ghost" className="gap-1"
                onClick={() => update(i, { specs: [...(alt.specs ?? []), { key: "", op: "eq", value: "" }] })}>
                <Plus className="h-3 w-3" /> مواصفة
              </Button>
            </div>
            {(alt.specs ?? []).map((s, k) => (
              <div key={k} className="grid grid-cols-[1fr_90px_1fr_90px_auto] gap-2">
                <Input placeholder="المواصفة (مثلاً القدرة)" value={s.key} onChange={(e) => updateSpec(i, k, { key: e.target.value })} />
                <Select value={s.op} onValueChange={(v) => {
                  const op = v as SpecOp;
                  let value: SpecValue = s.value;
                  if (op === "in" && !Array.isArray(value)) value = value === "" ? [] : [String(value)];
                  else if (op !== "in" && Array.isArray(value)) value = value[0] ?? "";
                  updateSpec(i, k, { op, value });
                }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{OPS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <SpecValueInput op={s.op} value={s.value} onChange={(value) => updateSpec(i, k, { value })} />
                <Input placeholder="الوحدة" value={s.unit ?? ""} onChange={(e) => updateSpec(i, k, { unit: e.target.value || undefined })} />
                <Button type="button" size="icon" variant="ghost" aria-label="حذف"
                  onClick={() => update(i, { specs: (alt.specs ?? []).filter((_, x) => x !== k) })}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
