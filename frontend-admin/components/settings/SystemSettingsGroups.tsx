"use client";

import { settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { arabicLabel, arabicSetting } from "@/lib/i18n";
import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { DateText, EmptyState, ErrorState, LoadingState } from "@/components/admin";
import {
  Loader2,
  Save,
  Settings,
  DollarSign,
  Package,
  Truck,
  Info,
} from "lucide-react";

interface SystemSetting {
  key: string;
  value: string;
  label: string | null;
  description: string | null;
  updatedAt: string;
  /** Declared in the backend settings registry: edited on «كل الإعدادات». */
  managedByRegistry?: boolean;
}

export interface GroupedSettings {
  [category: string]: SystemSetting[];
}

export const BANK_DETAILS_KEY = "platform_bank_details";

/**
 * Keys another settings tab already edits with a proper form. The system
 * table holds them too, so without this list they showed up as raw inputs a
 * second time — and "Save all" wrote the stale copy back over them.
 */
const OWNED_ELSEWHERE = new Set([
  BANK_DETAILS_KEY, // the bank card on the system tab
  // Pricing tab
  "commission_rate",
  "commission_max_cap_egp",
  "commission_bands",
  "minimum_margin_rate",
  "platform_commission_rate",
  "cabin_commission_rate",
  "credit_limit_default_egp",
  "cabin_deposit_percent",
  "return_window_days",
  "listing_stale_days",
  "reliability_min_score",
  "supplier_accept_timeout_minutes",
  "loyalty_enabled",
  "loyalty_window_days",
  "loyalty_silver_threshold_egp",
  "loyalty_gold_threshold_egp",
  "loyalty_silver_discount",
  "loyalty_gold_discount",
  "loyalty_margin_guard",
  "loyalty_monthly_cap_egp",
  // Deposits tab
  "order_deposit_enabled",
  "cod_cap_base_egp",
  "cod_cap_increment_egp",
  "cod_cap_max_egp",
  "order_deposit_percent",
  // Shipping tab's class-rate table
  "shipping_class_rates",
  // Calculator tab's rate-card grid
  "elevator_calculator_rates",
  // Superseded by contact.supportEmail on the contact tab; nothing reads it.
  "support_email",
]);

const categoryIcon = (category: string) => {
  const c = category.toLowerCase();
  if (c.includes("price") || c.includes("pricing") || c.includes("tax")) {
    return <DollarSign className="h-5 w-5" />;
  }
  if (
    c.includes("assignment") ||
    c.includes("availability") ||
    c.includes("order") ||
    c.includes("supplier") ||
    c.includes("payment")
  ) {
    return <Package className="h-5 w-5" />;
  }
  if (c.includes("ship") || c.includes("delivery")) {
    return <Truck className="h-5 w-5" />;
  }
  return <Settings className="h-5 w-5" />;
};

/**
 * Raw key/value editor for system_settings rows, limited to the categories
 * `includeCategory` accepts. Each top-level settings tab mounts it for its
 * own categories, so a row is never editable in two places.
 */
export function SystemSettingsGroups({
  includeCategory,
  emptyMessage = "لا توجد إعدادات هنا.",
}: {
  includeCategory: (category: string) => boolean;
  emptyMessage?: string;
}) {
  const [settings, setSettings] = useState<GroupedSettings>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<unknown>(null);
  // key -> updatedAt the rows were loaded with (lost-update protection).
  const versions = useRef<Record<string, string | null>>({});

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const data: GroupedSettings = await apiClient.getSystemSettings();

      const visible: GroupedSettings = {};
      const initial: Record<string, string> = {};
      Object.entries(data).forEach(([category, rows]) => {
        if (!category || !includeCategory(category)) return;
        rows.forEach((s) => {
          // Registry keys are edited on the unified screen; showing them here
          // too would let "Save" write a stale copy back over them.
          if (OWNED_ELSEWHERE.has(s.key) || s.managedByRegistry) return;
          (visible[category] ??= []).push(s);
          initial[s.key] = s.value;
          versions.current[s.key] = s.updatedAt ?? null;
        });
      });
      setSettings(visible);
      setFormData(initial);
    } catch (error: unknown) {
      console.error("Error fetching system settings:", error);
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, [includeCategory]);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  const handleSave = async () => {
    try {
      setSaving(true);
      const updates = Object.entries(formData).map(([key, value]) => ({
        key,
        value,
        expectedUpdatedAt: versions.current[key] ?? null,
      }));
      await apiClient.updateSystemSettings(updates);
      toast.success("تم تحديث الإعدادات بنجاح");
      await fetchSettings();
    } catch (error: unknown) {
      console.error("Error saving settings:", error);
      toast.error(settingsSaveErrorMessage(error, "تعذّر حفظ الإعدادات"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingState variant="list" count={3} />;
  }

  if (loadError) {
    return <ErrorState error={loadError} onRetry={() => void fetchSettings()} />;
  }

  const categories = Object.keys(settings);

  if (categories.length === 0) {
    return (
      <EmptyState
        compact
        icon={<Settings />}
        title={emptyMessage}
        description="الإعدادات التجارية (النسب والمدد والحدود ومفاتيح الربح) تُعدَّل من «كل الإعدادات»."
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/settings?tab=all">فتح كل الإعدادات</Link>
          </Button>
        }
      />
    );
  }

  const renderCategory = (category: string) => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {categoryIcon(category)}
          إعدادات {arabicLabel(category)}
        </CardTitle>
        <CardDescription>
          ضبط المعاملات المرتبطة بـ{arabicLabel(category)}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {settings[category].map((setting) => {
          const text = arabicSetting(setting.key, setting.label, setting.description);
          return (
            <div key={setting.key} className="space-y-2">
              <Label htmlFor={setting.key} className="text-base font-semibold">
                {text.label}
              </Label>
              {setting.description && (
                <div className="flex items-start gap-2 text-sm text-muted-foreground mb-2">
                  <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
                  <p>{text.description}</p>
                </div>
              )}
              <Input
                id={setting.key}
                value={formData[setting.key] || ""}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, [setting.key]: e.target.value }))
                }
                className="max-w-md"
              />
              <p className="text-xs text-muted-foreground">
                آخر تحديث: <DateText value={setting.updatedAt} withTime />
              </p>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      {categories.length === 1 ? (
        renderCategory(categories[0])
      ) : (
        <Tabs defaultValue={categories[0]} className="space-y-6">
          <TabsList className="w-full">
            {categories.map((category) => (
              <TabsTrigger key={category} value={category} className="flex items-center gap-2">
                {categoryIcon(category)}
                <span className="hidden sm:inline">{arabicLabel(category)}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          {categories.map((category) => (
            <TabsContent key={category} value={category} className="space-y-4">
              {renderCategory(category)}
            </TabsContent>
          ))}
        </Tabs>
      )}

      <div className="flex justify-end gap-4">
        <Button variant="outline" onClick={fetchSettings} disabled={saving}>
          إعادة تعيين
        </Button>
        <Button onClick={handleSave} disabled={saving} className="min-w-[120px]">
          {saving ? (
            <>
              <Loader2 className="me-2 h-4 w-4 animate-spin" />
              جارٍ الحفظ...
            </>
          ) : (
            <>
              <Save className="me-2 h-4 w-4" />
              حفظ
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
