"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SpecRowValue } from "@/lib/items/spec-rows";

/**
 * Keys the storefront already labels in Arabic (frontend-client
 * lib/catalog/specs.ts). Any other key — Arabic included — is shown on the
 * product page exactly as typed.
 */
const SUGGESTED_KEYS: Array<{ key: string; hint: string }> = [
  { key: "capacity", hint: "السعة" },
  { key: "load", hint: "الحمولة" },
  { key: "power", hint: "القدرة" },
  { key: "voltage", hint: "الجهد" },
  { key: "current", hint: "التيار" },
  { key: "speed", hint: "السرعة" },
  { key: "origin", hint: "بلد المنشأ" },
  { key: "dimensions", hint: "الأبعاد" },
  { key: "size", hint: "المقاس" },
  { key: "diameter", hint: "القطر" },
  { key: "material", hint: "الخامة" },
  { key: "model", hint: "الموديل" },
  { key: "type", hint: "النوع" },
  { key: "floors", hint: "عدد الأدوار" },
  { key: "stops", hint: "عدد الوقفات" },
  { key: "phase", hint: "عدد الفازات" },
  { key: "color", hint: "اللون" },
  { key: "compatibleWith", hint: "متوافق مع" },
];

export function SpecsEditor({
  rows,
  onChange,
}: {
  rows: SpecRowValue[];
  onChange: (rows: SpecRowValue[]) => void;
}) {
  const update = (index: number, patch: Partial<SpecRowValue>) =>
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const remove = (index: number) => onChange(rows.filter((_, i) => i !== index));
  const add = () => onChange([...rows, { key: "", value: "" }]);

  return (
    <div className="space-y-2">
      <Label>المواصفات الفنية</Label>
      <p className="text-xs text-muted-foreground">
        مواصفات حقيقية فقط (مثال: power = 10 حصان، origin = إيطاليا). تظهر في جدول المواصفات
        في صفحة الصنف، ولا داعي لتكرار الاسم أو العلامة التجارية هنا.
      </p>

      <datalist id="spec-key-suggestions">
        {SUGGESTED_KEYS.map((s) => (
          <option key={s.key} value={s.key}>
            {s.hint}
          </option>
        ))}
      </datalist>

      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed border-border p-3 text-center text-sm text-muted-foreground">
          لا توجد مواصفات بعد
        </p>
      ) : (
        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={index} className="flex items-start gap-2">
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                <Input
                  aria-label={`اسم المواصفة ${index + 1}`}
                  placeholder="المواصفة (مثال: power)"
                  list="spec-key-suggestions"
                  value={row.key}
                  onChange={(e) => update(index, { key: e.target.value })}
                  dir="auto"
                />
                <Input
                  aria-label={`قيمة المواصفة ${index + 1}`}
                  placeholder="القيمة (مثال: 10 حصان)"
                  value={row.value}
                  onChange={(e) => update(index, { value: e.target.value })}
                  dir="auto"
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => remove(index)}
                aria-label={`حذف المواصفة ${index + 1}`}
              >
                <Trash2 className="text-destructive" aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Button type="button" variant="outline" size="sm" onClick={add} className="gap-1.5">
        <Plus aria-hidden="true" />
        إضافة مواصفة
      </Button>
    </div>
  );
}
