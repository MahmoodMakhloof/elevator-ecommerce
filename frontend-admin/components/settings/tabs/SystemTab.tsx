"use client";

import { settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { QRCodeSVG } from "qrcode.react";
import { isValidInstapayLink } from "@/lib/settings/payment-rules";

import { useState, useEffect, useRef } from "react";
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
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Loader2, Save, Landmark } from "lucide-react";
import { ErrorState, LoadingState } from "@/components/admin";
import {
  BANK_DETAILS_KEY,
  SystemSettingsGroups,
  type GroupedSettings,
} from "@/components/settings/SystemSettingsGroups";

/** Categories that have their own top-level settings tab. */
const OWN_TAB_CATEGORIES = new Set(["assignment", "shipping", "services", "pro"]);
const isSystemCategory = (category: string) => !OWN_TAB_CATEGORIES.has(category);

interface BankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  instapay: string;
  instapayLink: string;
}

const EMPTY_BANK: BankDetails = {
  bankName: "",
  accountName: "",
  accountNumber: "",
  iban: "",
  instapay: "",
  instapayLink: "",
};

const BANK_FIELDS: Array<{ key: keyof BankDetails; label: string; placeholder?: string }> = [
  { key: "bankName", label: "اسم البنك (Bank name)" },
  { key: "accountName", label: "اسم الحساب (Account name)" },
  { key: "accountNumber", label: "رقم الحساب (Account number)" },
  { key: "iban", label: "IBAN" },
  { key: "instapay", label: "InstaPay", placeholder: "name@instapay" },
  { key: "instapayLink", label: "رابط الدفع بإنستاباي", placeholder: "https://ipn.eg/S/…/instapay/…" },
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

export function SystemTab() {
  const [loading, setLoading] = useState(true);
  const [bank, setBank] = useState<BankDetails>({ ...EMPTY_BANK });
  const [hasBankSetting, setHasBankSetting] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);

  // Version the bank card was loaded at (lost-update protection).
  const bankVersion = useRef<string | null>(null);

  const fetchBank = async () => {
    setLoadError(null);
    try {
      const { values, versions } = await apiClient.getRegistryValues([BANK_DETAILS_KEY]);
      bankVersion.current = versions[BANK_DETAILS_KEY] ?? null;
      setBank(parseBank(values[BANK_DETAILS_KEY]));
      setHasBankSetting(bankVersion.current !== null);
    } catch (error: unknown) {
      console.error("Error fetching bank details:", error);
      // Empty inputs here could be saved over the real account details.
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchBank();
  }, []);

  const handleSaveBank = async () => {
    if (bank.instapayLink.trim() !== "" && !isValidInstapayLink(bank.instapayLink)) {
      toast.error("يجب أن يكون رابط إنستاباي رابط https من ipn.eg أو instapay.com.eg");
      return;
    }
    try {
      setSavingBank(true);
      await apiClient.updateSystemSettings([
        { key: BANK_DETAILS_KEY, value: JSON.stringify(bank), expectedUpdatedAt: bankVersion.current },
      ]);
      toast.success("تم تحديث البيانات البنكية");
      await fetchBank();
    } catch (error: unknown) {
      console.error("Error saving bank details:", error);
      toast.error(settingsSaveErrorMessage(error, "تعذّر حفظ البيانات البنكية"));
    } finally {
      setSavingBank(false);
    }
  };

  if (loading) {
    return <LoadingState variant="detail" />;
  }

  if (loadError) {
    return (
      <ErrorState
        error={loadError}
        onRetry={() => {
          setLoading(true);
          void fetchBank();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Platform bank details — shown to customers paying cabin deposits into escrow */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Landmark className="h-5 w-5" /> البيانات البنكية للمنصة
          </CardTitle>
          <CardDescription>
            بيانات الحساب الذي يحوّل إليه العملاء قيمة الطلبات والعربون وشحن المحفظة، ويسدّد عليه الموردون فواتير العمولة.
            {!hasBankSetting && (
              <span className="ms-1 text-warning-text">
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
                  dir={f.key === "bankName" || f.key === "accountName" ? undefined : "ltr"}
                  onChange={(e) =>
                    setBank((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                />
              </div>
            ))}
          </div>
          {bank.instapayLink.trim() !== "" &&
            (isValidInstapayLink(bank.instapayLink) ? (
              <div className="flex items-center gap-4 rounded-lg border p-4">
                {/* The QR draws its own light quiet zone so it stays scannable in dark mode. */}
                <div className="shrink-0 overflow-hidden rounded-md">
                  <QRCodeSVG value={bank.instapayLink.trim()} size={128} marginSize={2} />
                </div>
                <p className="text-sm text-muted-foreground">
                  هذا رمز QR الذي سيظهر للعميل بجانب زر «ادفع بإنستاباي». امسحه بهاتفك وتأكد أنه يفتح صفحة الدفع الصحيحة قبل الحفظ.
                </p>
              </div>
            ) : (
              <p className="text-sm text-destructive">
                هذا الرابط ليس رابط إنستاباي صالحًا. يجب أن يبدأ بـ https://ipn.eg أو يكون على instapay.com.eg.
              </p>
            ))}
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

      <SystemSettingsGroups
        includeCategory={isSystemCategory}
        emptyMessage="لا توجد إعدادات نظام أخرى. باقي الإعدادات لها تبويبات خاصة في الأعلى."
      />
    </div>
  );
}
