"use client";

import { useMemo } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { CategoryTreeNode } from "@/lib/types";
import { arabicName } from "@/lib/i18n";

interface MainSubCategorySelectProps {
  /** The SUB-category id. The main is derived from it. */
  value?: string;
  onChange: (subCategoryId: string) => void;
  tree: CategoryTreeNode[];
  disabled?: boolean;
}

const NONE = "__none__";

/**
 * Two-step category picker for product forms: Main category → Sub-category.
 *
 * Replaces the flat CategorySelect here because products may only be attached
 * to a sub-category — a flat list mixing both invites exactly the mistake the
 * API now rejects. The category form still uses CategorySelect, since choosing
 * a *parent* is a different question.
 */
export function MainSubCategorySelect({
  value,
  onChange,
  tree,
  disabled,
}: MainSubCategorySelectProps) {
  // The selected main is inferred from the sub, so editing an existing product
  // shows both dropdowns filled in without storing the main separately.
  const selectedMainId = useMemo(() => {
    if (!value) return undefined;
    return tree.find((main) => main.children?.some((sub) => sub.id === value))?.id;
  }, [tree, value]);

  const subCategories = useMemo(
    () => tree.find((main) => main.id === selectedMainId)?.children ?? [],
    [tree, selectedMainId]
  );

  // Arabic UI: lead with the Arabic name and keep the English one as context
  // (the scraped catalog has rows with no Arabic name at all).
  const label = (category: { name: string; nameAr?: string }) =>
    category.nameAr?.trim() ? `${arabicName(category)} — ${category.name}` : category.name;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label>التصنيف الرئيسي</Label>
        <Select
          value={selectedMainId ?? NONE}
          disabled={disabled}
          onValueChange={(mainId) => {
            // Changing the main invalidates the sub — clear it rather than
            // leaving a sub that belongs to a different parent.
            onChange("");
            const firstSub = tree.find((m) => m.id === mainId)?.children?.[0];
            if (firstSub) onChange(firstSub.id);
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="اختر تصنيفًا رئيسيًا" />
          </SelectTrigger>
          <SelectContent>
            {tree.map((main) => (
              <SelectItem key={main.id} value={main.id}>
                {label(main)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>التصنيف الفرعي *</Label>
        <Select
          value={value || NONE}
          disabled={disabled || !selectedMainId}
          onValueChange={(subId) => onChange(subId === NONE ? "" : subId)}
        >
          <SelectTrigger className="w-full">
            <SelectValue
              placeholder={
                selectedMainId
                  ? "اختر تصنيفًا فرعيًا"
                  : "اختر التصنيف الرئيسي أولًا"
              }
            />
          </SelectTrigger>
          <SelectContent>
            {subCategories.map((sub) => (
              <SelectItem key={sub.id} value={sub.id}>
                {label(sub)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          تُضاف الأصناف إلى التصنيفات الفرعية ليتمكن العملاء من تصفحها.
        </p>
      </div>
    </div>
  );
}
