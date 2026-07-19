"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import type { BOMCategory, BOMUnit } from "@/lib/types";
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
import NextImage from "next/image";

// Formula syntax highlighting component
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

const units: { value: BOMUnit; label: string }[] = [
  { value: "PCS", label: "pcs" },
  { value: "SET", label: "set" },
  { value: "M", label: "m" },
  { value: "KG", label: "kg" },
];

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
};

export default function NewBomPatternPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  interface LoadedItem {
    id: string;
    name: string;
    nameAr?: string;
  }
  const [items, setItems] = useState<LoadedItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [patternItems, setPatternItems] = useState<PatternItemForm[]>([]);

  useEffect(() => {
    loadItems();
  }, []);

  const loadItems = async () => {
    try {
      setLoadingItems(true);
      const response = await apiClient.getItems();
      // Backend returns array directly, not wrapped in data object
      setItems(Array.isArray(response) ? response : response.items || []);
    } catch {
      toast.error("Failed to load items");
    } finally {
      setLoadingItems(false);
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
      },
    ]);
  };

  const updatePatternItem = (
    index: number,
    patch: Partial<PatternItemForm>
  ) => {
    setPatternItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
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
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    try {
      const mappedItems = patternItems
        .filter((i) => i.productRole.trim())
        .map((i) => {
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
            bomCategory: "ACCESSORY" as BOMCategory,
            productRole: i.productRole.trim(),
            quantityFormula: i.quantityFormula || "1",
            unit: i.unit!,
            itemSelectionRules,
          };
        });

      await apiClient.createBomPattern({
        name: name.trim(),
        description: description.trim() || undefined,
        isActive,
        priority,
        items: mappedItems,
      });
      toast.success("BOM pattern created");
      router.push("/dashboard/bom-patterns");
    } catch (error: unknown) {
      if (error instanceof Error && error.message === "Invalid JSON") return;
      const err = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to create BOM pattern";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/bom-patterns">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">New BOM Pattern</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Define how BOM items are generated based on project specifications
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pattern Info</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Standard 6 stops / 1mps / 1000kg"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="priority">Priority</Label>
              <Input
                id="priority"
                type="number"
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value || 0))}
              />
              <p className="text-[11px] text-muted-foreground">
                Higher priority patterns are considered first
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Internal description for this pattern"
            />
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={isActive ? "default" : "secondary"}
              className="cursor-pointer"
              onClick={() => setIsActive((v) => !v)}
            >
              {isActive ? "Active" : "Inactive"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Only active patterns can be used in projects
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Pattern Items</CardTitle>
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={addPatternItem}
            >
              <Plus className="h-4 w-4" />
              Add Item
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {patternItems.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No items yet. Add items to define doors, machines, controllers,
              etc.
            </p>
          )}
          {patternItems.map((item, index) => (
            <div
              key={index}
              className="space-y-4 rounded-lg border-2 border-border/60 bg-muted/20 p-4"
            >
              <div className="flex items-center justify-between">
                <Badge variant="outline">Item #{index + 1}</Badge>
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
                  <Label>Label</Label>
                  <Input
                    value={item.label}
                    onChange={(e) =>
                      updatePatternItem(index, { label: e.target.value })
                    }
                    placeholder="e.g., Landing Doors"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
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
                  <Label>Quantity Formula</Label>
                  <FormulaInput
                    value={item.quantityFormula}
                    onChange={(value) =>
                      updatePatternItem(index, {
                        quantityFormula: value,
                      })
                    }
                    placeholder="stops * elevatorsCount"
                  />
                  <div className="text-xs text-muted-foreground space-y-1">
                    <p>
                      <strong>Available variables:</strong>
                    </p>
                    <div className="grid grid-cols-2 gap-1">
                      <span>• stops</span>
                      <span>• elevatorsCount</span>
                      <span>• capacityKg</span>
                      <span>• speedMps</span>
                      <span>• buildingsCount</span>
                      <span>• floorsPerBuilding</span>
                    </div>
                    <p className="mt-1">
                      <strong>Examples:</strong>
                    </p>
                    <p>
                      • <code>stops * elevatorsCount</code> - Landing doors
                    </p>
                    <p>
                      • <code>elevatorsCount</code> - Machine per elevator
                    </p>
                    <p>
                      • <code>stops + 1</code> - Rails (stops + pit)
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Unit</Label>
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

              {/* Multiple Item Selection Rules */}
              <div className="space-y-4 rounded-lg border border-primary/30 bg-primary/5 p-4">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-semibold">
                    Item Selection Rules
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addRule(index)}
                  >
                    <Plus className="h-4 w-4" /> Add Rule
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Define different items for different conditions (e.g.,
                  automatic door vs manual door)
                </p>

                {item.selectionRules.length === 0 && (
                  <p className="text-sm text-muted-foreground italic">
                    No rules defined. Add a rule to select items based on
                    conditions.
                  </p>
                )}

                {item.selectionRules.map((rule, ruleIndex) => (
                  <div
                    key={rule.id}
                    className="space-y-3 rounded border border-border bg-background p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Badge variant="outline">Rule #{ruleIndex + 1}</Badge>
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
                        <Label>Item</Label>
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
                                loadingItems ? "Loading..." : "Select item"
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
                                  alt={selected?.name || "Item"}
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
                          Use as default (if no conditions match)
                        </Label>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm">
                          Conditions (ALL must match)
                        </Label>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => addCondition(index, rule.id)}
                        >
                          <Plus className="h-4 w-4" /> Add Condition
                        </Button>
                      </div>
                      {rule.conditions.length === 0 && (
                        <p className="text-xs text-muted-foreground">
                          No conditions. This rule will match any specification.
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
                              <SelectValue placeholder="Spec field" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="doorType">doorType</SelectItem>
                              <SelectItem value="machineType">
                                machineType
                              </SelectItem>
                              <SelectItem value="controlType">
                                controlType
                              </SelectItem>
                              <SelectItem value="cabinType">
                                cabinType
                              </SelectItem>
                              <SelectItem value="doorOriginPreference">
                                doorOriginPreference
                              </SelectItem>
                              <SelectItem value="machineOriginPreference">
                                machineOriginPreference
                              </SelectItem>
                              <SelectItem value="capacityKg">
                                capacityKg
                              </SelectItem>
                              <SelectItem value="stops">stops</SelectItem>
                              <SelectItem value="speedMps">speedMps</SelectItem>
                            </SelectContent>
                          </Select>
                          <span className="text-sm">=</span>
                          {/* Value selection / input */}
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
                                <SelectValue placeholder="Value" />
                              </SelectTrigger>
                              <SelectContent>
                                {c.field === "doorType" && (
                                  <>
                                    <SelectItem value="AUTOMATIC">
                                      AUTOMATIC
                                    </SelectItem>
                                    <SelectItem value="SEMI_AUTOMATIC">
                                      SEMI_AUTOMATIC
                                    </SelectItem>
                                  </>
                                )}
                                {c.field === "machineType" && (
                                  <>
                                    <SelectItem value="GEARED">
                                      GEARED
                                    </SelectItem>
                                    <SelectItem value="GEARLESS">
                                      GEARLESS
                                    </SelectItem>
                                  </>
                                )}
                                {c.field === "controlType" && (
                                  <>
                                    <SelectItem value="PLC">PLC</SelectItem>
                                    <SelectItem value="MICROPROCESSOR">
                                      MICROPROCESSOR
                                    </SelectItem>
                                  </>
                                )}
                                {c.field === "cabinType" && (
                                  <>
                                    <SelectItem value="STAINLESS">
                                      STAINLESS
                                    </SelectItem>
                                    <SelectItem value="WOOD">WOOD</SelectItem>
                                    <SelectItem value="CUSTOM">
                                      CUSTOM
                                    </SelectItem>
                                  </>
                                )}
                                {c.field === "doorOriginPreference" && (
                                  <>
                                    <SelectItem value="EGYPT">EGYPT</SelectItem>
                                    <SelectItem value="TURKEY">
                                      TURKEY
                                    </SelectItem>
                                    <SelectItem value="CHINA">CHINA</SelectItem>
                                    <SelectItem value="EUROPE">
                                      EUROPE
                                    </SelectItem>
                                    <SelectItem value="ITALY">ITALY</SelectItem>
                                    <SelectItem value="OTHER">OTHER</SelectItem>
                                  </>
                                )}
                                {c.field === "machineOriginPreference" && (
                                  <>
                                    <SelectItem value="EGYPT">EGYPT</SelectItem>
                                    <SelectItem value="TURKEY">
                                      TURKEY
                                    </SelectItem>
                                    <SelectItem value="CHINA">CHINA</SelectItem>
                                    <SelectItem value="EUROPE">
                                      EUROPE
                                    </SelectItem>
                                    <SelectItem value="ITALY">ITALY</SelectItem>
                                    <SelectItem value="OTHER">OTHER</SelectItem>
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
                              placeholder="Number or value"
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
          <Link href="/dashboard/bom-patterns">Cancel</Link>
        </Button>
        <Button onClick={handleSubmit} disabled={saving}>
          {saving ? "Saving..." : "Save Pattern"}
        </Button>
      </div>
    </div>
  );
}
