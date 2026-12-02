"use client";

import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { MAX_REQUEST_LINES, type LineKind } from "@/lib/market/types";
import { ContactHint } from "./ContactHint";
import { useMarket } from "./shared";

/** One more item in the same request (the main item is the title above). */
export interface DraftLine {
  key: string;
  kind: LineKind;
  name: string;
  quantity: number;
  unit: string;
  partNumber: string;
  notes: string;
}

let seq = 0;
export const newLine = (): DraftLine => ({ key: `l${Date.now().toString(36)}${++seq}`, kind: "PART", name: "", quantity: 1, unit: "", partNumber: "", notes: "" });

/**
 * "More items in the same request" (طلب عرض سعر بعدة بنود): parts or services,
 * each with a quantity and optional unit, part number and notes. Traders then
 * price the request line by line.
 */
export function QuoteLinesEditor({ lines, onChange }: { lines: DraftLine[]; onChange: (lines: DraftLine[]) => void }) {
  const { L } = useMarket();
  const max = MAX_REQUEST_LINES - 1;
  const set = (key: string, patch: Partial<DraftLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium">{L("بنود أخرى في الطلب نفسه", "More items in the same request")}</p>
        <p className="text-xs text-muted-foreground">
          {L("أضف قطعًا أو خدمات أخرى، وسيسعّرها التجار بندًا بندًا.", "Add other parts or services; traders price them line by line.")}
        </p>
      </div>
      {lines.map((l, i) => (
        <div key={l.key} className="space-y-2 rounded-md border p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{L(`البند ${i + 2}`, `Item ${i + 2}`)}</span>
            {(["PART", "SERVICE"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={l.kind === k}
                onClick={() => set(l.key, { kind: k })}
                className={`rounded-full border px-3 py-1 text-xs ${l.kind === k ? "border-electric bg-electric/10 font-semibold text-electric" : "hover:bg-muted"}`}
              >
                {k === "PART" ? L("قطعة", "Part") : L("خدمة", "Service")}
              </button>
            ))}
            <button
              type="button"
              className="ms-auto rounded p-1.5 text-destructive hover:bg-destructive/10"
              aria-label={L(`حذف البند ${i + 2}`, `Remove item ${i + 2}`)}
              onClick={() => onChange(lines.filter((x) => x.key !== l.key))}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-6">
            <Input
              className="h-10 sm:col-span-3"
              maxLength={200}
              aria-label={L(`اسم البند ${i + 2}`, `Item ${i + 2} name`)}
              placeholder={L("اسم القطعة أو الخدمة", "Part or service name")}
              value={l.name}
              onChange={(e) => set(l.key, { name: e.target.value })}
            />
            <Input
              className="h-10"
              type="number"
              min={1}
              max={100000}
              aria-label={L("الكمية", "Quantity")}
              value={l.quantity}
              onChange={(e) => set(l.key, { quantity: Math.max(1, Math.min(100000, Math.round(Number(e.target.value)) || 1)) })}
            />
            <Input className="h-10" maxLength={20} aria-label={L("الوحدة", "Unit")} placeholder={L("الوحدة", "Unit")} value={l.unit} onChange={(e) => set(l.key, { unit: e.target.value })} />
            <Input
              className="h-10"
              maxLength={80}
              aria-label={L("رقم القطعة", "Part number")}
              placeholder={L("رقم القطعة", "Part no.")}
              value={l.partNumber}
              onChange={(e) => set(l.key, { partNumber: e.target.value })}
            />
          </div>
          <Input
            className="h-10"
            maxLength={1000}
            aria-label={L("ملاحظات", "Notes")}
            placeholder={L("ملاحظات (اختياري)", "Notes (optional)")}
            value={l.notes}
            onChange={(e) => set(l.key, { notes: e.target.value })}
          />
          <ContactHint text={`${l.name} ${l.notes}`} side="customer" />
        </div>
      ))}
      <button
        type="button"
        disabled={lines.length >= max}
        onClick={() => onChange([...lines, newLine()])}
        className="flex items-center gap-1.5 rounded-md border border-dashed px-3 py-2 text-sm font-medium text-electric hover:bg-electric/5 disabled:opacity-50"
      >
        <Plus className="size-4" />
        {lines.length >= max ? L(`الحد الأقصى ${MAX_REQUEST_LINES} بندًا`, `At most ${MAX_REQUEST_LINES} items`) : L("إضافة بند", "Add item")}
      </button>
    </div>
  );
}
