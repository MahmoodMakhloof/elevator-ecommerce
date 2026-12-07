"use client";

import { useState } from "react";
import type { BillOfMaterialItem, BOMUnit, Item } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiClient } from "@/lib/api/client";
import { Trash2, Edit2, Check, X, Plus, Package } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { BOMItemSelector } from "./BOMItemSelector";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { EmptyState } from "@/components/ui/empty-state";
import { StepHint } from "@/components/ui/step-hint";
import { InfoTip } from "@/components/ui/info-tip";

interface BOMTableProps {
  items: (BillOfMaterialItem & { item?: Item })[];
  projectId: string;
  isConfirmed?: boolean;
  onUpdate?: () => void;
  /**
   * «تقديري» line totals by bom item id (GET /projects/:id/bom-estimate).
   * When given, an estimate column is shown; null value = «غير متاح».
   */
  estimates?: Record<string, number | null> | null;
}

const BOM_UNITS: BOMUnit[] = ["PCS", "SET", "M", "KG"];

function firstImage(item?: Item): string | undefined {
  return Array.isArray(item?.images) && item.images.length > 0 ? item.images[0] : undefined;
}

/** Catalog photo of the line's part; falls back to a neutral part icon. */
function ItemThumb({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className="flex size-14 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-muted-foreground">
        <Package className="size-5" />
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-14 shrink-0 rounded-md border border-border bg-white object-contain p-1"
    />
  );
}

export function BOMTable({
  items,
  projectId,
  isConfirmed = false,
  onUpdate,
  estimates,
}: BOMTableProps) {
  const { toast } = useToast();
  const { t, locale } = useLanguage();
  const unitLabel = (unit: string) => locale === "ar" ? ({ PCS: "قطعة", SET: "طقم", M: "متر", KG: "كجم" }[unit] || unit) : unit;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);

  const [editForm, setEditForm] = useState<{
    itemId: string;
    quantity: number;
    unit: BOMUnit;
  } | null>(null);

  const [addForm, setAddForm] = useState<{
    itemId: string;
    quantity: number;
    unit: BOMUnit;
  }>({
    itemId: "",
    quantity: 1,
    unit: "PCS",
  });

  const handleEdit = (item: BillOfMaterialItem & { item?: Item }) => {
    if (isConfirmed) return;
    setEditingId(item.id);
    setEditForm({
      itemId: item.itemId || "",
      quantity: item.quantity,
      unit: item.unit,
    });
  };

  const handleSave = async (itemId: string) => {
    if (!editForm) return;

    setLoading(itemId);
    try {
      // Only send itemId on a real swap: the backend pins the line
      // (customerPinned) whenever the item changes, so echoing the current
      // item on a quantity-only edit must not look like a choice.
      const original = items.find((i) => i.id === itemId);
      const { itemId: pickedItemId, ...rest } = editForm;
      const payload =
        pickedItemId && pickedItemId !== (original?.itemId || "")
          ? editForm
          : rest;
      await apiClient.updateBomItem(projectId, itemId, payload);
      toast({
        title: t.common.success,
        description: t.projectDetails.bomTable.updateSuccess,
      });
      setEditingId(null);
      setEditForm(null);
      onUpdate?.();
    } catch (error: any) {
      toast({
        title: t.common.error,
        description:
          error.response?.data?.message || t.projectDetails.bomTable.updateError,
        variant: "destructive",
      });
    } finally {
      setLoading(null);
    }
  };

  const handleCancel = () => {
    setEditingId(null);
    setEditForm(null);
  };

  const handleDelete = async (itemId: string) => {
    if (isConfirmed) return;
    if (!confirm(t.projectDetails.bomTable.deleteConfirm)) return;

    setLoading(itemId);
    try {
      await apiClient.deleteBomItem(projectId, itemId);
      toast({
        title: t.common.success,
        description: t.projectDetails.bomTable.deleteSuccess,
      });
      onUpdate?.();
    } catch (error: any) {
      toast({
        title: t.common.error,
        description:
          error.response?.data?.message || t.projectDetails.bomTable.deleteError,
        variant: "destructive",
      });
    } finally {
      setLoading(null);
    }
  };

  const handleAdd = async () => {
    if (!addForm.itemId) {
      toast({
        title: t.common.error,
        description: t.projectDetails.bomTable.selectItem,
        variant: "destructive",
      });
      return;
    }

    setLoading("add");
    try {
      await apiClient.addBomItem(projectId, {
        itemId: addForm.itemId,
        quantity: addForm.quantity,
        unit: addForm.unit,
      });
      toast({
        title: t.common.success,
        description: t.projectDetails.bomTable.addSuccess,
      });
      setAdding(false);
      setAddForm({
        itemId: "",
        quantity: 1,
        unit: "PCS",
      });
      onUpdate?.();
    } catch (error: any) {
      toast({
        title: t.common.error,
        description:
          error.response?.data?.message || t.projectDetails.bomTable.addError,
        variant: "destructive",
      });
    } finally {
      setLoading(null);
    }
  };

  if (!items.length && !adding) {
    return (
      <EmptyState
        icon={<Package />}
        title={t.projectDetails.bomTable.noItems}
        action={
          !isConfirmed ? (
            <div className="flex flex-col items-center gap-3">
              <StepHint>{t.guidance.bom.addTip}</StepHint>
              <Button onClick={() => setAdding(true)} variant="outline">
                <Plus className="size-4" />
                {t.projectDetails.bomTable.addItem}
              </Button>
            </div>
          ) : undefined
        }
      />
    );
  }

  const isMasked = items.some((i) => i.item?.masked);

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        {isMasked && (
          <div className="flex items-start gap-3 border-b border-border bg-electric/5 p-4 text-sm text-muted-foreground">
            <Package className="mt-0.5 size-4 shrink-0 text-electric" />
            <span className="leading-relaxed">
              {t.projectDetails.bomTable.maskedHint}
            </span>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="min-w-full text-start text-sm">
            <thead className="border-b border-border bg-surface text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-5 py-3.5 text-start font-semibold">
                  {t.projectDetails.bomTable.item}
                </th>
                <th className="px-5 py-3.5 text-start font-semibold">
                  {t.projectDetails.bomTable.category}
                </th>
                <th className="px-5 py-3.5 text-end font-semibold">
                  <span className="inline-flex items-center gap-1">
                    {t.projectDetails.bomTable.quantity}
                    <InfoTip text={t.guidance.bom.quantityTip} side="bottom" />
                  </span>
                </th>
                <th className="px-5 py-3.5 text-start font-semibold">
                  {t.projectDetails.bomTable.unit}
                </th>
                {estimates && (
                  <th className="px-5 py-3.5 text-end font-semibold">{t.bomTool.estimateColumn}</th>
                )}
                {!isConfirmed && (
                  <th className="px-5 py-3.5 text-end font-semibold">
                    {t.projectDetails.bomTable.actions}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => {
                const isEditing = editingId === item.id;
                const isLoading = loading === item.id;

                return (
                  <tr
                    key={item.id}
                    className="transition-colors odd:bg-surface/40 hover:bg-accent/40"
                  >
                    <td className="px-5 py-3.5">
                      {isEditing ? (
                        <div className="w-64">
                          <BOMItemSelector
                            initialItem={item.item}
                            categoryFilter={item.item?.category?.id}
                            value={editForm?.itemId}
                            onChange={(itemId) =>
                              setEditForm((prev) =>
                                prev ? { ...prev, itemId } : null
                              )
                            }
                            excludeItemIds={items
                              .filter((i) => i.id !== item.id)
                              .map((i) => i.itemId)
                              .filter((id): id is string => !!id)}
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-3 font-medium">
                          <ItemThumb src={firstImage(item.item)} />
                          <span className="line-clamp-2 min-w-[10rem]">
                            {(locale === "ar" ? item.item?.nameAr || item.item?.name : item.item?.name) ||
                              item.productRole || t.projectDetails.bomTable.unknownItem}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {item.item?.category?.name ? (
                        <Badge variant="secondary">
                          {locale === "ar" ? item.item.category.nameAr || item.item.category.name : item.item.category.name}
                        </Badge>
                      ) : item.category ? (
                        <Badge variant="secondary">
                          {locale === "ar" ? ({ DOOR: "أبواب", MACHINE: "ماكينات", CONTROLLER: "لوحات تحكم", RAIL: "سكك", CABLE: "كابلات", ACCESSORY: "ملحقات", SAFETY: "أمان", ELECTRICAL: "كهرباء", CABIN_FIXTURES: "تجهيزات الكابينة" }[item.category] || item.category) : item.category.toLowerCase()}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">N/A</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      {isEditing ? (
                        <Input
                          type="number"
                          min="1"
                          value={editForm?.quantity || 0}
                          onChange={(e) =>
                            setEditForm((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    quantity: parseInt(e.target.value) || 1,
                                  }
                                : null
                            )
                          }
                          className="h-9 w-20 ms-auto text-end"
                        />
                      ) : (
                        <span className="font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      {isEditing ? (
                        <Select
                          value={editForm?.unit}
                          onValueChange={(value) =>
                            setEditForm((prev) =>
                              prev ? { ...prev, unit: value as BOMUnit } : null
                            )
                          }
                        >
                          <SelectTrigger className="h-11 w-24">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {BOM_UNITS.map((unit) => (
                              <SelectItem key={unit} value={unit}>
                                {unitLabel(unit)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Badge variant="outline">{unitLabel(item.unit)}</Badge>
                      )}
                    </td>
                    {estimates && (
                      <td className="px-5 py-3.5 text-end tabular-nums">
                        {typeof estimates[item.id] === "number" && (estimates[item.id] as number) > 0 ? (
                          new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US", { maximumFractionDigits: 0 }).format(estimates[item.id] as number)
                        ) : (
                          <span className="text-xs text-muted-foreground">{t.bomTool.notAvailable}</span>
                        )}
                      </td>
                    )}
                    {!isConfirmed && (
                      <td className="px-5 py-3.5">
                        {isEditing ? (
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleSave(item.id)}
                              disabled={isLoading}
                              className="size-8 text-success"
                            >
                              <Check className="size-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={handleCancel}
                              disabled={isLoading}
                              className="size-8 text-destructive"
                            >
                              <X className="size-4" />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleEdit(item)}
                              disabled={isLoading}
                              className="size-8"
                            >
                              <Edit2 className="size-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleDelete(item.id)}
                              disabled={isLoading}
                              className="size-8 text-destructive"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {adding && (
                <tr className="bg-electric/5">
                  <td className="px-5 py-3.5" colSpan={2}>
                    <div className="w-full max-w-md">
                      <BOMItemSelector
                        value={addForm.itemId}
                        onChange={(itemId) =>
                          setAddForm((prev) => ({ ...prev, itemId }))
                        }
                        excludeItemIds={items
                          .map((i) => i.itemId)
                          .filter((id): id is string => !!id)}
                      />
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-end">
                    <Input
                      type="number"
                      min="1"
                      value={addForm.quantity}
                      onChange={(e) =>
                        setAddForm((prev) => ({
                          ...prev,
                          quantity: parseInt(e.target.value) || 1,
                        }))
                      }
                      className="h-9 w-20 ms-auto text-end"
                    />
                  </td>
                  <td className="px-5 py-3.5">
                    <Select
                      value={addForm.unit}
                      onValueChange={(value) =>
                        setAddForm((prev) => ({ ...prev, unit: value as BOMUnit }))
                      }
                    >
                      <SelectTrigger className="h-11 w-24">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BOM_UNITS.map((unit) => (
                          <SelectItem key={unit} value={unit}>
                            {unitLabel(unit)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  {estimates && <td className="px-5 py-3.5" />}
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={handleAdd}
                        disabled={loading === "add"}
                        className="size-8 text-success"
                      >
                        <Check className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => {
                          setAdding(false);
                          setAddForm({
                            itemId: "",
                            quantity: 1,
                            unit: "PCS",
                          });
                        }}
                        disabled={loading === "add"}
                        className="size-8 text-destructive"
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {/* Footer: item count + add action */}
        <div className="space-y-3 border-t border-border bg-surface/40 p-4">
          {!isConfirmed && <StepHint>{t.guidance.bom.addTip}</StepHint>}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-medium text-muted-foreground">
            <span className="font-semibold text-foreground tabular-nums">
              {items.length}
            </span>{" "}
            {t.projectDetails.bomTable.item}
          </p>
          {!isConfirmed && !adding && (
            <Button
              onClick={() => setAdding(true)}
              size="sm"
              variant="outline"
              className="w-full sm:w-auto"
            >
              <Plus className="size-4" />
              {t.projectDetails.bomTable.addItem}
            </Button>
          )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
