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
        title: t('common.success'),
        description: t('projectDetails.bomTable.updateSuccess'),
      });
      setEditingId(null);
      setEditForm(null);
      onUpdate?.();
    } catch (error: any) {
      toast({
        title: t('common.error'),
        description: error.response?.data?.message || t('projectDetails.bomTable.updateError'),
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
    if (!confirm(t('projectDetails.bomTable.deleteConfirm'))) return;

    setLoading(itemId);
    try {
      await apiClient.deleteBomItem(projectId, itemId);
      toast({
        title: t('common.success'),
        description: t('projectDetails.bomTable.deleteSuccess'),
      });
      onUpdate?.();
    } catch (error: any) {
      toast({
        title: t('common.error'),
        description: error.response?.data?.message || t('projectDetails.bomTable.deleteError'),
        variant: "destructive",
      });
    } finally {
      setLoading(null);
    }
  };

  const handleAdd = async () => {
    if (!addForm.itemId) {
      toast({
        title: t('common.error'),
        description: t('projectDetails.bomTable.selectItem'),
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
        title: t('common.success'),
        description: t('projectDetails.bomTable.addSuccess'),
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
        title: t('common.error'),
        description: error.response?.data?.message || t('projectDetails.bomTable.addError'),
        variant: "destructive",
      });
    } finally {
      setLoading(null);
    }
  };

  if (!items.length && !adding) {
    return (
      <Card className="border border-gray-800 bg-gray-950">
        <CardContent className="py-10 text-center text-sm text-gray-400">
          <p>{t('projectDetails.bomTable.noItems')}</p>
          {!isConfirmed && (
            <Button
              onClick={() => setAdding(true)}
              className="mt-4"
              size="sm"
              variant="outline"
            >
              <Plus className="mr-2 h-4 w-4" />
              {t('projectDetails.bomTable.addItem')}
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border border-gray-800 bg-gray-950">
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs text-gray-200">
            <thead className="border-b border-gray-800 bg-gray-900/80 text-[11px] uppercase tracking-wide text-gray-400">
              <tr>
                <th className="px-4 py-3">{t('projectDetails.bomTable.item')}</th>
                <th className="px-4 py-3">{t('projectDetails.bomTable.category')}</th>
                <th className="px-4 py-3">{t('projectDetails.bomTable.quantity')}</th>
                <th className="px-4 py-3">{t('projectDetails.bomTable.unit')}</th>
                {!isConfirmed && <th className="px-4 py-3">{t('projectDetails.bomTable.actions')}</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const isEditing = editingId === item.id;
                const isLoading = loading === item.id;

                return (
                  <tr
                    key={item.id}
                    className="border-b border-gray-800/60 bg-gray-950/40 last:border-0"
                  >
                    <td className="px-4 py-3 text-[11px] font-medium">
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
                        <div className="flex items-center gap-2">
                          <Package className="h-4 w-4 text-primary" />
                          <span>{item.item?.name || t('projectDetails.bomTable.unknownItem')}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-gray-300">
                      {item.item?.category?.name || item.category?.toLowerCase() || "N/A"}
                    </td>
                    <td className="px-4 py-3 text-[11px]">
                      {isEditing ? (
                        <Input
                          type="number"
                          min="1"
                          value={editForm?.quantity || 0}
                          onChange={(e) =>
                            setEditForm((prev) =>
                              prev
                                ? { ...prev, quantity: parseInt(e.target.value) || 1 }
                                : null
                            )
                          }
                          className="h-8 w-20 text-[11px]"
                        />
                      ) : (
                        item.quantity
                      )}
                    </td>
                    <td className="px-4 py-3 text-[11px]">
                      {isEditing ? (
                        <Select
                          value={editForm?.unit}
                          onValueChange={(value) =>
                            setEditForm((prev) =>
                              prev ? { ...prev, unit: value as BOMUnit } : null
                            )
                          }
                        >
                          <SelectTrigger className="h-8 w-24 text-[11px]">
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
                        item.unit
                      )}
                    </td>
                    {!isConfirmed && (
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleSave(item.id)}
                              disabled={isLoading}
                              className="h-7 w-7 p-0"
                            >
                              <Check className="h-3 w-3 text-green-500" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={handleCancel}
                              disabled={isLoading}
                              className="h-7 w-7 p-0"
                            >
                              <X className="h-3 w-3 text-red-500" />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleEdit(item)}
                              disabled={isLoading}
                              className="h-7 w-7 p-0"
                            >
                              <Edit2 className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDelete(item.id)}
                              disabled={isLoading}
                              className="h-7 w-7 p-0"
                            >
                              <Trash2 className="h-3 w-3 text-red-500" />
                            </Button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {adding && (
                <tr className="border-b border-gray-800/60 bg-gray-900/40">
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
                      className="h-8 w-20 text-[11px]"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <Select
                      value={addForm.unit}
                      onValueChange={(value) =>
                        setAddForm((prev) => ({ ...prev, unit: value as BOMUnit }))
                      }
                    >
                      <SelectTrigger className="h-8 w-24 text-[11px]">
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
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={handleAdd}
                        disabled={loading === "add"}
                        className="h-7 w-7 p-0"
                      >
                        <Check className="h-3 w-3 text-green-500" />
                      </Button>
                      <Button
                        size="sm"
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
                        className="h-7 w-7 p-0"
                      >
                        <X className="h-3 w-3 text-red-500" />
                      </Button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!isConfirmed && !adding && (
          <div className="border-t border-gray-800 p-4">
            <Button
              onClick={() => setAdding(true)}
              size="sm"
              variant="outline"
              className="w-full"
            >
              <Plus className="mr-2 h-4 w-4" />
              {t('projectDetails.bomTable.addItem')}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
