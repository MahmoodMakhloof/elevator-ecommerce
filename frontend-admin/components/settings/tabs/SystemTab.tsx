"use client";

import { arabicLabel, arabicSetting } from "@/lib/i18n";

import { useState, useEffect } from "react";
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
import {
  Loader2,
  Save,
  Settings,
  DollarSign,
  Package,
  Truck,
  Info,
  Landmark,
} from "lucide-react";

interface SystemSetting {
  key: string;
  value: string;
  label: string | null;
  description: string | null;
  updatedAt: string;
}

interface GroupedSettings {
  [category: string]: SystemSetting[];
}

const BANK_DETAILS_KEY = "platform_bank_details";

interface BankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  instapay: string;
}

const EMPTY_BANK: BankDetails = {
  bankName: "",
  accountName: "",
  accountNumber: "",
  iban: "",
  instapay: "",
};

const BANK_FIELDS: Array<{ key: keyof BankDetails; label: string; placeholder?: string }> = [
  { key: "bankName", label: "اسم البنك (Bank name)" },
  { key: "accountName", label: "اسم الحساب (Account name)" },
  { key: "accountNumber", label: "رقم الحساب (Account number)" },
  { key: "iban", label: "IBAN" },
  { key: "instapay", label: "InstaPay", placeholder: "name@instapay" },
];

function parseBank(raw: string | undefined): BankDetails {
  if (!raw) return { ...EMPTY_BANK };
  try {
    const parsed = JSON.parse(raw);
    return { ...EMPTY_BANK, ...parsed };
  } catch {
    return { ...EMPTY_BANK };
  }
}

export default function SystemSettingsPage() {
  const [settings, setSettings] = useState<GroupedSettings>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [bank, setBank] = useState<BankDetails>({ ...EMPTY_BANK });
  const [hasBankSetting, setHasBankSetting] = useState(false);
  const [savingBank, setSavingBank] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getSystemSettings();
      setSettings(data);

      // Initialize form data
      const initial: Record<string, string> = {};
      let bankRaw: string | undefined;
      let bankFound = false;
      Object.values(data)
        .flat()
        .forEach((setting) => {
          const s = setting as SystemSetting;
          initial[s.key] = s.value;
          if (s.key === BANK_DETAILS_KEY) {
            bankRaw = s.value;
            bankFound = true;
          }
        });
      setFormData(initial);
      setBank(parseBank(bankRaw));
      setHasBankSetting(bankFound);
    } catch (error: unknown) {
      console.error("Error fetching system settings:", error);
      toast.error("تعذر تحميل الإعدادات");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBank = async () => {
    try {
      setSavingBank(true);
      await apiClient.updateSystemSettings([
        { key: BANK_DETAILS_KEY, value: JSON.stringify(bank) },
      ]);
      toast.success("تم تحديث البيانات البنكية");
      await fetchSettings();
    } catch (error: unknown) {
      console.error("Error saving bank details:", error);
      toast.error("تعذر حفظ البيانات البنكية");
    } finally {
      setSavingBank(false);
    }
  };

  const handleInputChange = (key: string, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    try {
      setSaving(true);

      // Convert form data to array of updates
      const updates = Object.entries(formData).map(([key, value]) => ({
        key,
        value,
      }));

      await apiClient.updateSystemSettings(updates);
      toast.success("تم تحديث الإعدادات بنجاح");
      await fetchSettings();
    } catch (error: unknown) {
      console.error("Error saving settings:", error);
      toast.error("تعذر حفظ الإعدادات");
    } finally {
      setSaving(false);
    }
  };

  const getCategoryIcon = (category: string) => {
    if (!category) return <Settings className="h-5 w-5" />;

    const c = category.toLowerCase();
    if (c.includes("price") || c.includes("pricing") || c.includes("tax")) {
      return <DollarSign className="h-5 w-5" />;
    }

    if (c.includes("assignment") || c.includes("availability")) {
      return <Package className="h-5 w-5" />;
    }

    if (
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

  const getCategoryTitle = (category: string) => {
    return arabicLabel(category);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const categories = Object.keys(settings).filter(Boolean);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">إعدادات النظام</h1>
        <p className="text-muted-foreground mt-2">
          ضبط متغيرات المنصة ومعاملاتها
        </p>
      </div>

      {/* Platform bank details — shown to customers paying cabin deposits into escrow */}
      <Card className="border-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Landmark className="h-5 w-5" /> البيانات البنكية للمنصة
          </CardTitle>
          <CardDescription>
            بيانات الحساب التي يحوّل إليها العملاء عربون الكبائن (تُعرض في صفحة الدفع).
            {!hasBankSetting && (
              <span className="ms-1 text-amber-600">
                لم يتم ضبطها بعد — احفظها لإنشاء الإعداد.
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {BANK_FIELDS.map((f) => (
              <div key={f.key} className="space-y-2">
                <Label htmlFor={`bank-${f.key}`} className="text-sm font-semibold">
                  {f.label}
                </Label>
                <Input
                  id={`bank-${f.key}`}
                  value={bank[f.key] || ""}
                  placeholder={f.placeholder}
                  onChange={(e) =>
                    setBank((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <Button onClick={handleSaveBank} disabled={savingBank} className="min-w-[160px]">
              {savingBank ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" /> جارٍ الحفظ...
                </>
              ) : (
                <>
                  <Save className="me-2 h-4 w-4" /> حفظ البيانات البنكية
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {categories.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center justify-center min-h-[400px] text-center">
              <Settings className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">لا توجد إعدادات للنظام</h3>
              <p className="text-muted-foreground max-w-md">
                ستظهر إعدادات النظام بعد إعدادها في قاعدة البيانات. تُدار من إعدادات الخادم.
              </p>
              <Button variant="outline" onClick={fetchSettings} className="mt-6">
                تحديث الإعدادات
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Tabs defaultValue={categories[0]} className="space-y-6">
            <TabsList className="w-full">
              {categories.map((category) => (
                <TabsTrigger
                  key={category}
                  value={category}
                  className="flex items-center gap-2"
                >
                  {getCategoryIcon(category)}
                  <span className="hidden sm:inline">
                    {getCategoryTitle(category)}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>

            {categories.map((category) => (
              <TabsContent key={category} value={category} className="space-y-4">
            <Card className="border-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {getCategoryIcon(category)}
                  {getCategoryTitle(category)} الإعدادات
                </CardTitle>
                <CardDescription>
                  ضبط المعاملات المرتبطة بـ{getCategoryTitle(category)}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {settings[category]
                  ?.filter((setting) => setting.key !== BANK_DETAILS_KEY)
                  .map((setting) => (
                  <div key={setting.key} className="space-y-2">
                    <Label
                      htmlFor={setting.key}
                      className="text-base font-semibold"
                    >
                      {arabicSetting(setting.key, setting.label, setting.description).label}
                    </Label>
                    {setting.description && (
                      <div className="flex items-start gap-2 text-sm text-muted-foreground mb-2">
                        <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
                        <p>{arabicSetting(setting.key, setting.label, setting.description).description}</p>
                      </div>
                    )}
                    <Input
                      id={setting.key}
                      value={formData[setting.key] || ""}
                      onChange={(e) =>
                        handleInputChange(setting.key, e.target.value)
                      }
                      className="max-w-md"
                    />
                    <p className="text-xs text-muted-foreground">
                      آخر تحديث:{" "}
                      {new Date(setting.updatedAt).toLocaleString("ar-EG")}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>

          <div className="flex justify-end gap-4">
            <Button variant="outline" onClick={fetchSettings} disabled={saving}>
              إعادة تعيين
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="min-w-[120px]"
            >
              {saving ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  جارٍ الحفظ...
                </>
              ) : (
                <>
                  <Save className="me-2 h-4 w-4" />
                  حفظ الكل
                </>
              )}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
