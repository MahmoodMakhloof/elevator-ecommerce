"use client";

import { Package } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { formatCurrency, cn, type AppLocale } from "@/lib/utils";
import { ReplacementPicker } from "./ReplacementPicker";
import { ReturnQuantityStepper } from "./ReturnQuantityStepper";
import type { LineState, ReturnKind, ReturnOrderLine } from "./types";

/**
 * One order line in the "pick items" step. Purely presentational: selection,
 * quantity and replacement changes all go back to the page's handlers.
 */
export function ReturnItemCard({
  item,
  line,
  returnKind,
  locale,
  onToggle,
  onQuantityChange,
  onReplacementChange,
}: {
  item: ReturnOrderLine;
  line: LineState | undefined;
  returnKind: ReturnKind | "";
  locale: AppLocale;
  onToggle: (checked: boolean) => void;
  onQuantityChange: (quantity: number) => void;
  onReplacementChange: (patch: Partial<LineState>) => void;
}) {
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const isExchange = returnKind === "EXCHANGE";
  const isSelected = !!line;
  const sameItemId = item?.item?.id || item?.itemId;

  return (
    <div
      className={cn(
        "rounded-md border transition-colors",
        isSelected
          ? "border-primary/50 bg-accent/40 ring-1 ring-primary/20"
          : "border-border bg-card hover:border-border-strong hover:bg-surface/50"
      )}
    >
      {/* The whole row is the checkbox's label, so the tap target is the card. */}
      <label
        htmlFor={`select-${item.id}`}
        className="flex min-h-11 cursor-pointer items-start gap-3 p-4"
      >
        <Checkbox
          id={`select-${item.id}`}
          checked={isSelected}
          onCheckedChange={(checked) => onToggle(checked as boolean)}
          className="mt-3"
        />
        <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-surface text-muted-foreground">
          <Package className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-medium text-foreground">
            {item.item?.name || item.item?.nameAr || L("منتج", "Item")}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-small text-muted-foreground">
            <span>
              {L("الكمية المشتراة: ", "Purchased qty: ")}
              <span className="font-medium tabular-nums text-foreground">{item.quantity}</span>
            </span>
            <span className="font-semibold tabular-nums text-foreground">
              {formatCurrency(item.price * item.quantity, locale)}
            </span>
          </span>
        </span>
      </label>

      {isSelected && (
        <div className="space-y-4 border-t border-border/70 px-4 pb-4 pt-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1.5">
              <Label htmlFor={`qty-${item.id}`} className="block text-caption">
                {isExchange
                  ? L("الكمية المراد استبدالها", "Quantity to exchange")
                  : L("الكمية المراد إرجاعها", "Quantity to return")}
              </Label>
              <ReturnQuantityStepper
                id={`qty-${item.id}`}
                value={line?.quantity || 1}
                max={item.quantity}
                onChange={onQuantityChange}
                locale={locale}
              />
            </div>
            {returnKind === "REFUND_ONLY" && (
              <p className="text-small text-muted-foreground">
                {L("قيمة الاسترداد: ", "Refund value: ")}
                <span className="font-semibold tabular-nums text-foreground">
                  {formatCurrency(item.price * (line?.quantity || 1), locale)}
                </span>
              </p>
            )}
          </div>

          {isExchange && (
            <ReplacementPicker
              line={line}
              sameItemId={sameItemId}
              sameItemLabel={
                item.item?.name || item.item?.nameAr || L("نفس الصنف", "the same item")
              }
              locale={locale}
              onChange={onReplacementChange}
            />
          )}
        </div>
      )}
    </div>
  );
}
