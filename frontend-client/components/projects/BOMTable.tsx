"use client";

import { useState } from "react";
import type { BillOfMaterialItem, BOMUnit, Item } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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

interface BOMTableProps {
  items: (BillOfMaterialItem & { item?: Item })[];
  projectId: string;
  isConfirmed?: boolean;
  onUpdate?: () => void;
}

const BOM_UNITS: BOMUnit[] = ["PCS", "SET", "M", "KG"];

export function BOMTable({
  items,
  projectId,
  isConfirmed = false,
  onUpdate,
}: BOMTableProps) {
  const { toast } = useToast();
  const { t } = useLanguage();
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
      await apiClient.updateBomItem(projectId, itemId, editForm);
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
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="rounded-full bg-accent p-4">
            <Package className="size-6 text-primary" />
          </div>
          <p className="text-sm text-muted-foreground">
            {t.projectDetails.bomTable.noItems}
          </p>
          {!isConfirmed && (
            <Button onClick={() => setAdding(true)} size="sm" variant="outline">
              <Plus className="size-4" />
              {t.projectDetails.bomTable.addItem}
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="min-w-full text-start text-sm">
            <thead className="border-b border-border bg-surface text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-start font-medium">
                  {t.projectDetails.bomTable.item}
                </th>
                <th className="px-4 py-3 text-start font-medium">
                  {t.projectDetails.bomTable.category}
                </th>
                <th className="px-4 py-3 text-start font-medium">
                  {t.projectDetails.bomTable.quantity}
                </th>
                <th className="px-4 py-3 text-start font-medium">
                  {t.projectDetails.bomTable.unit}
                </th>
                {!isConfirmed && (
                  <th className="px-4 py-3 text-start font-medium">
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
                  <tr key={item.id} className="transition-colors hover:bg-surface">
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <div className="w-64">
                          <BOMItemSelector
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
                        <div className="flex items-center gap-2 font-medium">
                          <Package className="size-4 text-primary" />
                          <span>
                            {item.item?.name ||
                              t.projectDetails.bomTable.unknownItem}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.item?.category?.name ||
                        item.category?.toLowerCase() ||
                        "N/A"}
                    </td>
                    <td className="px-4 py-3">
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
                          className="h-9 w-20"
                        />
                      ) : (
                        <span className="font-medium">{item.quantity}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <Select
                          value={editForm?.unit}
                          onValueChange={(value) =>
                            setEditForm((prev) =>
                              prev ? { ...prev, unit: value as BOMUnit } : null
                            )
                          }
                        >
                          <SelectTrigger className="h-9 w-24">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {BOM_UNITS.map((unit) => (
                              <SelectItem key={unit} value={unit}>
                                {unit}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="text-muted-foreground">{item.unit}</span>
                      )}
                    </td>
                    {!isConfirmed && (
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="flex gap-1">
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
                          <div className="flex gap-1">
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
                <tr className="bg-accent/40">
                  <td className="px-4 py-3" colSpan={2}>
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
                  <td className="px-4 py-3">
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
                      className="h-9 w-20"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <Select
                      value={addForm.unit}
                      onValueChange={(value) =>
                        setAddForm((prev) => ({ ...prev, unit: value as BOMUnit }))
                      }
                    >
                      <SelectTrigger className="h-9 w-24">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BOM_UNITS.map((unit) => (
                          <SelectItem key={unit} value={unit}>
                            {unit}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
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
        {!isConfirmed && !adding && (
          <div className="border-t border-border p-4">
            <Button
              onClick={() => setAdding(true)}
              size="sm"
              variant="outline"
              className="w-full"
            >
              <Plus className="size-4" />
              {t.projectDetails.bomTable.addItem}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
