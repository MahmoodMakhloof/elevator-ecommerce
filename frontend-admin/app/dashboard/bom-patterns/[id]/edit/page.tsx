"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import type { BOMCategory, BOMUnit, BomAlternative, BomPattern, BomPatternItem } from "@/lib/types";
import { arabicLabel } from "@/lib/i18n";
import { AlternativesEditor, type CategoryOption, cleanAlternatives } from "@/components/bom/AlternativesEditor";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, ArrowLeft, Trash2, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { Skeleton } from "@/components/ui/skeleton";
import NextImage from "next/image";

// Formula syntax highlighting component (copied from new/page.tsx)
const FormulaInput = ({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) => {
  const variables = [
    "stops",
    "elevatorsCount",
    "capacityKg",
    "speedMps",
    "buildingsCount",
    "floorsPerBuilding",
    "doorWidthCm",
    "floorHeightM",
    "pitDepthM",
    "overheadM",
    "travelM",
    "shaftM",
    "requiredHp",
    "requiredKw",
    "machineType",
    "doorType",
    "controlType",
  ];

  const escapeHtml = (unsafe: string) =>
    unsafe
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const highlightFormula = (formula: string) => {
    let highlighted = escapeHtml(formula);
    variables.forEach((variable) => {
      const regex = new RegExp(`\\b${variable}\\b`, "g");
      highlighted = highlighted.replace(
        regex,
        `<span class="font-bold text-blue-600">${variable}</span>`
      );
    });
    return highlighted;
  };

  return (
    <div className="relative">
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="font-mono"
      />
      {value && (
        <div
          className="absolute inset-0 pointer-events-none font-mono px-3 py-2 text-sm leading-5 whitespace-nowrap overflow-hidden"
          style={{ color: "transparent" }}
          dangerouslySetInnerHTML={{
            __html: highlightFormula(value),
          }}
        />
      )}
    </div>
  );
};

const BOM_CATEGORY_VALUES: BOMCategory[] = [
  "DOOR",
  "MACHINE",
  "CONTROLLER",
  "RAIL",
  "CABLE",
  "ACCESSORY",
  "SAFETY",
  "ELECTRICAL",
  "CABIN_FIXTURES",
];

const units: { value: BOMUnit; label: string }[] = [
  { value: "PCS", label: "قطعة" },
  { value: "SET", label: "طقم" },
  { value: "M", label: "متر" },
  { value: "KG", label: "كجم" },
];

type CategoryNode = { id: string; name: string; nameAr?: string | null; children?: CategoryNode[] };

type ConditionRow = { field: string; value: string };

type SelectionRule = {
  id: string;
  conditions: ConditionRow[];
  itemId?: string;
  itemName?: string;
  isDefault: boolean;
};

type PatternItemForm = {
  label: string;
  productRole: string;
  quantityFormula: string;
  unit?: BOMUnit;
  selectionRules: SelectionRule[];
  bomCategory: BOMCategory;
  categoryId?: string | null;
  sortOrder?: number;
  requiredAttributes?: Record<string, unknown>;
  attributesFormula?: Record<string, unknown> | null;
  alternatives: BomAlternative[];
  /** Rules exactly as loaded; sent back verbatim unless the rule form was edited. */
  originalSelectionRules?: BomPatternItem["itemSelectionRules"];
  hasOriginalSelectionRules?: boolean;
  selectionRulesDirty?: boolean;
};

export default function EditBomPatternPage() {
  const params = useParams();
  const id = params?.id as string;
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [patternItems, setPatternItems] = useState<PatternItemForm[]>([]);
  const [categoryOptions, setCategoryOptions] = useState<CategoryOption[]>([]);
  const [brandOptions, setBrandOptions] = useState<Array<{ id: string; name: string; nameAr?: string | null }>>([]);

  useEffect(() => {
    // GET /categories returns active roots, each with its active `children`.
    apiClient
      .getCategories(true)
      .then((cats: CategoryNode[]) => {
        const flat: CategoryOption[] = [];
        for (const c of cats ?? []) {
          flat.push({ id: c.id, label: c.nameAr || c.name });
          for (const ch of c.children ?? []) flat.push({ id: ch.id, label: `— ${ch.nameAr || ch.name}` });
        }
        setCategoryOptions(flat);
      })
      .catch(() => toast.error("تعذر تحميل الأقسام"));
    apiClient
      .getBrands()
      .then((b) => setBrandOptions(b ?? []))
      .catch(() => toast.error("تعذر تحميل الماركات"));
  }, []);

  useEffect(() => {
    loadItems();
    if (id) loadPattern();
  }, [id]);

  const loadItems = async () => {
    try {
      setLoadingItems(true);
      const response = await apiClient.getItems();
      // Backend returns array directly, not wrapped in data object
      setItems(Array.isArray(response) ? response : response.items || []);
    } catch (error) {
      toast.error("تعذر تحميل الأصناف");
    } finally {
      setLoadingItems(false);
    }
  };

  const loadPattern = async () => {
    setLoading(true);
    try {
      const pattern: BomPattern = await apiClient.getBomPattern(id);
      setName(pattern.name);
      setDescription(pattern.description || "");
      setPriority(pattern.priority);
      setIsActive(pattern.isActive);
      setPatternItems(
        (pattern.items || []).map((it, idx) => ({
          label: it.label || "",
          productRole: it.productRole,
          quantityFormula: it.quantityFormula || "",
          unit: it.unit,
          bomCategory: it.bomCategory,
          categoryId: it.categoryId ?? null,
          sortOrder: it.sortOrder ?? idx,
          requiredAttributes: it.requiredAttributes,
          attributesFormula: it.attributesFormula ?? null,
          alternatives: it.alternatives ?? [],
          originalSelectionRules: it.itemSelectionRules ?? null,
          hasOriginalSelectionRules: true,
          selectionRulesDirty: false,
          selectionRules: (it.itemSelectionRules || []).map(
            (rule: any, ruleIdx: number) => {
              const conditions: ConditionRow[] = [];
              if (rule.when && typeof rule.when === "object") {
                Object.entries(rule.when).forEach(([field, value]) => {
                  conditions.push({ field, value: String(value) });
                });
              }
              return {
                id: `${Date.now()}-${idx}-${ruleIdx}`,
                conditions,
                itemId: rule.useItemId,
                itemName: undefined,
                isDefault: rule.default || false,
              };
            }
          ),
        }))
      );
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error.message ||
        "تعذر تحميل القالب";
      toast.error(message);
      router.push("/dashboard/bom-patterns");
    } finally {
      setLoading(false);
    }
  };

  const addPatternItem = () => {
    setPatternItems((prev) => [
      ...prev,
      {
        label: "",
        productRole: "",
        quantityFormula: "stops * elevatorsCount",
        unit: "PCS",
        selectionRules: [],
        bomCategory: "ACCESSORY",
        alternatives: [],
      },
    ]);
  };

  const updatePatternItem = (
    index: number,
    patch: Partial<PatternItemForm>
  ) => {
    // Any change to the rule form marks the line's legacy rules as edited, so
    // they are rebuilt from the form instead of sent back as loaded.
    const dirty = patch.selectionRules !== undefined ? { selectionRulesDirty: true } : {};
    setPatternItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch, ...dirty } : item))
    );
  };

  const removePatternItem = (index: number) => {
    setPatternItems((prev) => prev.filter((_, i) => i !== index));
  };

  const addRule = (patternIndex: number) => {
    const item = patternItems[patternIndex];
    const newRule: SelectionRule = {
      id: Date.now().toString(),
      conditions: [],
      itemId: undefined,
      itemName: undefined,
      isDefault: false,
    };
    updatePatternItem(patternIndex, {
      selectionRules: [...item.selectionRules, newRule],
    });
  };

  const updateRule = (
    patternIndex: number,
    ruleId: string,
    patch: Partial<SelectionRule>
  ) => {
    const item = patternItems[patternIndex];
    const updatedRules = item.selectionRules.map((rule) =>
      rule.id === ruleId ? { ...rule, ...patch } : rule
    );
    updatePatternItem(patternIndex, { selectionRules: updatedRules });
  };

  const removeRule = (patternIndex: number, ruleId: string) => {
    const item = patternItems[patternIndex];
    updatePatternItem(patternIndex, {
      selectionRules: item.selectionRules.filter((rule) => rule.id !== ruleId),
    });
  };

  const addCondition = (patternIndex: number, ruleId: string) => {
    const item = patternItems[patternIndex];
    const rule = item.selectionRules.find((r) => r.id === ruleId);
    if (rule) {
      updateRule(patternIndex, ruleId, {
        conditions: [...rule.conditions, { field: "", value: "" }],
      });
    }
  };

  const updateCondition = (
    patternIndex: number,
    ruleId: string,
    condIndex: number,
    patch: Partial<ConditionRow>
  ) => {
    const item = patternItems[patternIndex];
    const rule = item.selectionRules.find((r) => r.id === ruleId);
    if (rule) {
      const updatedConditions = rule.conditions.map((c, i) =>
        i === condIndex ? { ...c, ...patch } : c
      );
      updateRule(patternIndex, ruleId, { conditions: updatedConditions });
    }
  };

  const removeCondition = (
    patternIndex: number,
    ruleId: string,
    condIndex: number
  ) => {
    const item = patternItems[patternIndex];
    const rule = item.selectionRules.find((r) => r.id === ruleId);
    if (rule) {
      updateRule(patternIndex, ruleId, {
        conditions: rule.conditions.filter((_, i) => i !== condIndex),
      });
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      toast.error("الاسم مطلوب");
      return;
    }
    setSaving(true);
    try {
      let droppedAlternatives = 0;
      const mappedItems = patternItems
        .filter((i) => i.productRole.trim())
        .map((i, idx) => {
          const cleaned = cleanAlternatives(i.alternatives);
          droppedAlternatives += cleaned.droppedNoCategory;
          const itemSelectionRules = i.selectionRules
            .filter((rule) => rule.itemId)
            .map((rule) => {
              const whenObj: Record<string, string> = {};
              rule.conditions.forEach((c) => {
                if (c.field && c.value) whenObj[c.field] = c.value;
              });
              return {
                when: Object.keys(whenObj).length ? whenObj : undefined,
                default: rule.isDefault,
                useItemId: rule.itemId!,
              };
            });

          return {
            label: i.label.trim() || undefined,
            bomCategory: i.bomCategory,
            categoryId: i.categoryId ?? undefined,
            sortOrder: idx,
            requiredAttributes: i.requiredAttributes,
            attributesFormula: i.attributesFormula ?? undefined,
            alternatives: cleaned.alternatives,
            productRole: i.productRole.trim(),
            quantityFormula: i.quantityFormula || "1",
            unit: i.unit!,
            // The rule form is lossy (stringifies numeric `when` values, turns
            // null into [], drops rules without an item), so untouched lines
            // send back exactly what was loaded.
            itemSelectionRules:
              i.hasOriginalSelectionRules && !i.selectionRulesDirty
                ? i.originalSelectionRules
                : itemSelectionRules,
          };
        });

      await apiClient.updateBomPattern(id, {
        name: name.trim(),
        description: description.trim() || undefined,
        isActive,
        priority,
        items: mappedItems,
      });
      toast.success("تم تحديث قالب قائمة المواد");
      if (droppedAlternatives > 0) {
        toast(`تم تجاهل ${droppedAlternatives} بديل بدون قسم`, { icon: "⚠" });
      }
      router.push("/dashboard/bom-patterns");
    } catch (error: unknown) {
      if (error instanceof Error && error.message === "صيغة JSON غير صالحة") return;
      const err = error as any;
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "تعذر تحديث قالب قائمة المواد";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/bom-patterns">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">تعديل قالب قائمة المواد</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            تحديث طريقة إنشاء أصناف قائمة المواد حسب مواصفات المشروع
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>بيانات القالب</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">الاسم</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="قياسي: 6 وقفات / 1 متر/ث / 1000 كجم"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="priority">الأولوية</Label>
              <Input
                id="priority"
                type="number"
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value || 0))}
              />
              <p className="text-[11px] text-muted-foreground">
                تُراجع القوالب ذات الأولوية الأعلى أولًا
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">الوصف</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="وصف داخلي لهذا القالب"
            />
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={isActive ? "default" : "secondary"}
              className="cursor-pointer"
              onClick={() => setIsActive((v) => !v)}
            >
              {isActive ? "نشط" : "غير نشط"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              القوالب النشطة فقط متاحة للاستخدام في المشاريع
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>أصناف القالب</CardTitle>
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={addPatternItem}
            >
              <Plus className="h-4 w-4" />
              إضافة صنف
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {patternItems.length === 0 && (
            <p className="text-sm text-muted-foreground">
              لا توجد أصناف بعد. أضف الأبواب والماكينات ولوحات التحكم وغيرها.
            </p>
          )}
          {patternItems.map((item, index) => (
            <div
              key={index}
              className="space-y-4 rounded-lg border-2 border-border/60 bg-muted/20 p-4"
            >
              <div className="flex items-center justify-between">
                <Badge variant="outline">الصنف رقم {index + 1}</Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removePatternItem(index)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>التسمية</Label>
                  <Input
                    value={item.label}
                    onChange={(e) =>
                      updatePatternItem(index, { label: e.target.value })
                    }
                    placeholder="مثال: أبواب الأدوار"
                  />
                </div>
                <div className="space-y-2">
                  <Label>الدور</Label>
                  <Input
                    value={item.productRole}
                    onChange={(e) =>
                      updatePatternItem(index, { productRole: e.target.value })
                    }
                    placeholder="landing-door, machine..."
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>فئة قائمة المواد</Label>
                  <Select
                    value={item.bomCategory}
                    onValueChange={(value: BOMCategory) =>
                      updatePatternItem(index, { bomCategory: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BOM_CATEGORY_VALUES.map((value) => (
                        <SelectItem key={value} value={value}>
                          {arabicLabel(value)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>معادلة الكمية</Label>
                  <FormulaInput
                    value={item.quantityFormula}
                    onChange={(v) =>
                      updatePatternItem(index, { quantityFormula: v })
                    }
                    placeholder="stops * elevatorsCount"
                  />
                  <p className="text-xs text-muted-foreground">
                    المتغيرات المتاحة: stops، elevatorsCount، capacityKg، speedMps، buildingsCount، floorsPerBuilding
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>الوحدة</Label>
                  <Select
                    value={item.unit}
                    onValueChange={(value: BOMUnit) =>
                      updatePatternItem(index, { unit: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {units.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <AlternativesEditor
                value={item.alternatives}
                onChange={(v) => updatePatternItem(index, { alternatives: v })}
                categories={categoryOptions}
                brands={brandOptions}
              />

              {/* Item Selection Rules */}
              <div className="space-y-4 rounded-lg border border-primary/30 bg-primary/5 p-4">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-semibold">
                    قواعد اختيار الصنف
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addRule(index)}
                  >
                    <Plus className="h-4 w-4" /> إضافة قاعدة
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  حدد أصنافًا مختلفة حسب الشروط (مثل الباب الأوتوماتيكي أو اليدوي)
                </p>

                {item.selectionRules.length === 0 && (
                  <p className="text-sm text-muted-foreground italic">
                    لا توجد قواعد. أضف قاعدة لاختيار الأصناف حسب الشروط.
                  </p>
                )}

                {item.selectionRules.map((rule, ruleIndex) => (
                  <div
                    key={rule.id}
                    className="space-y-3 rounded border border-border bg-background p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Badge variant="outline">القاعدة رقم {ruleIndex + 1}</Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeRule(index, rule.id)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label>الصنف</Label>
                        <Select
                          value={rule.itemId}
                          onValueChange={(value) => {
                            const selected = items.find(
                              (it) => it.id === value
                            );
                            updateRule(index, rule.id, {
                              itemId: value,
                              itemName: selected?.name,
                            });
                          }}
                          disabled={loadingItems}
                        >
                          <SelectTrigger>
                            <SelectValue
                              placeholder={
                                loadingItems ? "جارٍ التحميل..." : "اختر صنفًا"
                              }
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {items.map((it) => (
                              <SelectItem key={it.id} value={it.id}>
                                <div className="flex items-center gap-2">
                                  {(it as any).images?.[0] && (
                                    <NextImage
                                      src={(it as any).images[0]}
                                      alt={it.name}
                                      width={24}
                                      height={24}
                                      className="rounded object-cover"
                                    />
                                  )}
                                  <span>
                                    {it.name} {it.nameAr && `(${it.nameAr})`}
                                  </span>
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {rule.itemId &&
                          (() => {
                            const selected = items.find(
                              (it) => it.id === rule.itemId
                            );
                            if (!selected || !(selected as any)?.images?.[0])
                              return null;
                            return (
                              <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-md border border-border/50">
                                <NextImage
                                  src={(selected as any).images[0]}
                                  alt={selected?.name || "الصنف"}
                                  width={40}
                                  height={40}
                                  className="rounded object-cover"
                                />
                                <div className="text-xs">
                                  <p className="font-medium">
                                    {selected?.name}
                                  </p>
                                  {selected?.nameAr && (
                                    <p className="text-muted-foreground">
                                      {selected.nameAr}
                                    </p>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                      </div>
                      <div className="flex items-center gap-2 mt-6">
                        <input
                          type="checkbox"
                          id={`default-${index}-${rule.id}`}
                          checked={rule.isDefault}
                          onChange={(e) =>
                            updateRule(index, rule.id, {
                              isDefault: e.target.checked,
                            })
                          }
                          className="h-4 w-4"
                        />
                        <Label
                          htmlFor={`default-${index}-${rule.id}`}
                          className="text-sm"
                        >
                          استخدام كاختيار افتراضي (عند عدم تطابق الشروط)
                        </Label>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm">
                          الشروط (يجب تطابق جميعها)
                        </Label>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => addCondition(index, rule.id)}
                        >
                          <Plus className="h-4 w-4" /> إضافة شرط
                        </Button>
                      </div>
                      {rule.conditions.length === 0 && (
                        <p className="text-xs text-muted-foreground">
                          لا توجد شروط. هذه القاعدة تطابق أي مواصفات.
                        </p>
                      )}
                      {rule.conditions.map((c, ci) => (
                        <div key={ci} className="flex gap-2 items-center">
                          <Select
                            value={c.field}
                            onValueChange={(v) =>
                              updateCondition(index, rule.id, ci, { field: v })
                            }
                          >
                            <SelectTrigger className="w-48">
                              <SelectValue placeholder="حقل المواصفات" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="doorType">نوع الباب</SelectItem>
                              <SelectItem value="machineType">
                                نوع الماكينة
                              </SelectItem>
                              <SelectItem value="controlType">
                                نوع التحكم
                              </SelectItem>
                              <SelectItem value="cabinType">
                                نوع الكابينة
                              </SelectItem>
                              <SelectItem value="doorOriginPreference">
                                منشأ الباب
                              </SelectItem>
                              <SelectItem value="machineOriginPreference">
                                منشأ الماكينة
                              </SelectItem>
                              <SelectItem value="capacityKg">
                                الحمولة (كجم)
                              </SelectItem>
                              <SelectItem value="stops">عدد الوقفات</SelectItem>
                              <SelectItem value="speedMps">السرعة (متر/ث)</SelectItem>
                            </SelectContent>
                          </Select>
                          <span className="text-sm">=</span>
                          {[
                            "doorType",
                            "machineType",
                            "controlType",
                            "cabinType",
                            "doorOriginPreference",
                            "machineOriginPreference",
                          ].includes(c.field) ? (
                            <Select
                              value={c.value}
                              onValueChange={(v) =>
                                updateCondition(index, rule.id, ci, {
                                  value: v,
                                })
                              }
                            >
                              <SelectTrigger className="w-56">
                                <SelectValue placeholder="القيمة" />
                              </SelectTrigger>
                              <SelectContent>
                                {c.field === "doorType" && (
                                  <>
                                    <SelectItem value="AUTOMATIC">
                                      أوتوماتيكي
                                    </SelectItem>
                                    <SelectItem value="SEMI_AUTOMATIC">
                                      نصف أوتوماتيكي
                                    </SelectItem>
                                  </>
                                )}
                                {c.field === "machineType" && (
                                  <>
                                    <SelectItem value="GEARED">
                                      بتروس
                                    </SelectItem>
                                    <SelectItem value="GEARLESS">
                                      بدون تروس
                                    </SelectItem>
                                  </>
                                )}
                                {c.field === "controlType" && (
                                  <>
                                    <SelectItem value="PLC">وحدة تحكم مبرمجة</SelectItem>
                                    <SelectItem value="MICROPROCESSOR">
                                      معالج دقيق
                                    </SelectItem>
                                  </>
                                )}
                                {c.field === "cabinType" && (
                                  <>
                                    <SelectItem value="STAINLESS">
                                      ستانلس ستيل
                                    </SelectItem>
                                    <SelectItem value="WOOD">خشب</SelectItem>
                                    <SelectItem value="CUSTOM">
                                      مخصص
                                    </SelectItem>
                                  </>
                                )}
                                {c.field === "doorOriginPreference" && (
                                  <>
                                    <SelectItem value="EGYPT">مصر</SelectItem>
                                    <SelectItem value="TURKEY">
                                      تركيا
                                    </SelectItem>
                                    <SelectItem value="CHINA">الصين</SelectItem>
                                    <SelectItem value="EUROPE">
                                      أوروبا
                                    </SelectItem>
                                    <SelectItem value="ITALY">إيطاليا</SelectItem>
                                    <SelectItem value="OTHER">أخرى</SelectItem>
                                  </>
                                )}
                                {c.field === "machineOriginPreference" && (
                                  <>
                                    <SelectItem value="EGYPT">مصر</SelectItem>
                                    <SelectItem value="TURKEY">
                                      تركيا
                                    </SelectItem>
                                    <SelectItem value="CHINA">الصين</SelectItem>
                                    <SelectItem value="EUROPE">
                                      أوروبا
                                    </SelectItem>
                                    <SelectItem value="ITALY">إيطاليا</SelectItem>
                                    <SelectItem value="OTHER">أخرى</SelectItem>
                                  </>
                                )}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Input
                              value={c.value}
                              onChange={(e) =>
                                updateCondition(index, rule.id, ci, {
                                  value: e.target.value,
                                })
                              }
                              type="text"
                              placeholder="رقم أو قيمة"
                              className="w-56"
                            />
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeCondition(index, rule.id, ci)}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" asChild>
          <Link href="/dashboard/bom-patterns">إلغاء</Link>
        </Button>
        <Button onClick={handleSubmit} disabled={saving}>
          {saving ? "جارٍ الحفظ..." : "تحديث القالب"}
        </Button>
      </div>
    </div>
  );
}
