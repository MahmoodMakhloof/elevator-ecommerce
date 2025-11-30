"use client";

import { useState } from "react";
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
  SelectValue
} from "@/components/ui/select";
import { Plus, ArrowLeft, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";

const bomCategories: { value: BOMCategory; label: string }[] = [
  { value: "DOOR", label: "Door" },
  { value: "MACHINE", label: "Machine" },
  { value: "CONTROLLER", label: "Controller" },
  { value: "RAIL", label: "Rail" },
  { value: "CABLE", label: "Cable" },
  { value: "ACCESSORY", label: "Accessory" }
];

const units: { value: BOMUnit; label: string }[] = [
  { value: "PCS", label: "pcs" },
  { value: "SET", label: "set" },
  { value: "M", label: "m" },
  { value: "KG", label: "kg" }
];

type PatternItemForm = {
  label: string;
  bomCategory?: BOMCategory;
  productRole: string;
  quantityFormula: string;
  unit?: BOMUnit;
  requiredAttributesText: string;
  subcategoryRulesText: string;
  attributesFormulaText: string;
};

export default function NewBomPatternPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [items, setItems] = useState<PatternItemForm[]>([]);

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        label: "",
        bomCategory: "DOOR",
        productRole: "",
        quantityFormula: "stops * elevatorsCount",
        unit: "PCS",
        requiredAttributesText: "{\"doorType\":\"SEMI_AUTOMATIC\"}",
        subcategoryRulesText:
          "[{\"when\":{\"doorType\":\"SEMI_AUTOMATIC\"},\"useSubcategory\":\"SEMI_AUTO\"}]",
        attributesFormulaText:
          "{\"origin\":\"=doorOriginPreference\",\"capacityKg\":\"=capacityKg\"}"
      }
    ]);
  };

  const updateItem = (index: number, patch: Partial<PatternItemForm>) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    try {
      const mappedItems = items
        .filter((i) => i.productRole.trim())
        .map((i) => {
          let requiredAttributes: Record<string, any> | undefined;
          let subcategoryRules: any | undefined;
          let attributesFormula: Record<string, any> | undefined;
          if (i.requiredAttributesText.trim()) {
            try {
              requiredAttributes = JSON.parse(i.requiredAttributesText);
            } catch {
              toast.error("Invalid JSON in required attributes");
              throw new Error("Invalid JSON");
            }
          }
          if (i.subcategoryRulesText.trim()) {
            try {
              subcategoryRules = JSON.parse(i.subcategoryRulesText);
            } catch {
              toast.error("Invalid JSON in subcategory rules");
              throw new Error("Invalid JSON");
            }
          }
          if (i.attributesFormulaText.trim()) {
            try {
              attributesFormula = JSON.parse(i.attributesFormulaText);
            } catch {
              toast.error("Invalid JSON in attributes formula");
              throw new Error("Invalid JSON");
            }
          }
          return {
            label: i.label.trim() || undefined,
            bomCategory: i.bomCategory!,
            productRole: i.productRole.trim(),
            quantityFormula: i.quantityFormula || "1",
            unit: i.unit!,
            requiredAttributes,
            subcategoryRules,
            attributesFormula,
          };
        });

      await apiClient.createBomPattern({
        name: name.trim(),
        description: description.trim() || undefined,
        isActive,
        priority,
        items: mappedItems
      });
      toast.success("BOM pattern created");
      router.push("/dashboard/bom-patterns");
    } catch (error: any) {
      if (error?.message === "Invalid JSON") return;
      const message =
        error?.response?.data?.message || error.message || "Failed to create BOM pattern";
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
            Define how BOM items are generated for a certain installation style.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pattern info</CardTitle>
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
                Higher priority patterns are considered first if multiple patterns are applicable.
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Internal description for this pattern / style."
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
              Only active patterns can be used in projects.
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Pattern items</CardTitle>
            <Button variant="outline" size="sm" className="gap-2" onClick={addItem}>
              <Plus className="h-4 w-4" />
              Add item
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {items.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No items yet. Add items to define doors, machines, controllers, etc.
            </p>
          )}
          {items.map((item, index) => (
            <div
              key={index}
              className="space-y-3 rounded-lg border border-border/60 bg-muted/40 p-4"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>Item #{index + 1}</span>
                  {item.quantityFormula && (
                    <span>
                      Formula:{" "}
                      <span className="font-semibold">{item.quantityFormula}</span>
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeItem(index)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>

              <div className="grid gap-3 md:grid-cols-4">
                <div className="space-y-1">
                  <Label>Label (optional)</Label>
                  <Input
                    value={item.label}
                    onChange={(e) =>
                      updateItem(index, { label: e.target.value })
                    }
                    placeholder="Landing doors"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Category</Label>
                  <Select
                    value={item.bomCategory}
                    onValueChange={(value: BOMCategory) =>
                      updateItem(index, { bomCategory: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {bomCategories.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Role</Label>
                  <Input
                    value={item.productRole}
                    onChange={(e) =>
                      updateItem(index, { productRole: e.target.value })
                    }
                    placeholder="landing-door, machine, controller..."
                  />
                </div>
                <div className="space-y-1">
                  <Label>Quantity formula</Label>
                  <Input
                    value={item.quantityFormula}
                    onChange={(e) =>
                      updateItem(index, { quantityFormula: e.target.value })
                    }
                    placeholder="stops * elevatorsCount"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Example: {"stops * elevatorsCount"}
                  </p>
                </div>
                <div className="space-y-1">
                  <Label>Unit</Label>
                  <Select
                    value={item.unit}
                    onValueChange={(value: BOMUnit) =>
                      updateItem(index, { unit: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select unit" />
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

              <div className="space-y-1">
                <Label>Required attributes (JSON)</Label>
                <Textarea
                  value={item.requiredAttributesText}
                  onChange={(e) =>
                    updateItem(index, { requiredAttributesText: e.target.value })
                  }
                  rows={3}
                />
                <p className="text-[11px] text-muted-foreground">
                  Example: {"{ \"originPreference\": \"TURKEY\", \"doorType\": \"SEMI_AUTOMATIC\" }"}
                </p>
              </div>
              <div className="space-y-1">
                <Label>Subcategory rules (JSON)</Label>
                <Textarea
                  value={item.subcategoryRulesText}
                  onChange={(e) =>
                    updateItem(index, { subcategoryRulesText: e.target.value })
                  }
                  rows={3}
                />
                <p className="text-[11px] text-muted-foreground">
                  Example: {"[{\"when\":{\"doorType\":\"SEMI_AUTOMATIC\"},\"useSubcategory\":\"SEMI_AUTO\"}]"}
                </p>
              </div>
              <div className="space-y-1">
                <Label>Attributes formula (JSON)</Label>
                <Textarea
                  value={item.attributesFormulaText}
                  onChange={(e) =>
                    updateItem(index, { attributesFormulaText: e.target.value })
                  }
                  rows={3}
                />
                <p className="text-[11px] text-muted-foreground">
                  Example: {"{ \"origin\": \"=doorOriginPreference\", \"capacityKg\": \"=capacityKg\" }"}
                </p>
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
          {saving ? "Saving..." : "Save pattern"}
        </Button>
      </div>
    </div>
  );
}


