"use client";

import { QRCodeSVG } from "qrcode.react";
import { isValidInstapayLink } from "@/lib/settings/payment-rules";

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
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Loader2, Save, Landmark } from "lucide-react";
import {
  BANK_DETAILS_KEY,
  SystemSettingsGroups,
  type GroupedSettings,
} from "@/components/settings/SystemSettingsGroups";

/** Categories that have their own top-level settings tab. */
const OWN_TAB_CATEGORIES = new Set(["assignment", "shipping", "services"]);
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

  const fetchBank = async () => {
    try {
      const data: GroupedSettings = await apiClient.getSystemSettings();
      const row = Object.values(data)
        .flat()
        .find((s) => s.key === BANK_DETAILS_KEY);
      setBank(parseBank(row?.value));
      setHasBankSetting(Boolean(row));
    } catch (error: unknown) {
      console.error("Error fetching bank details:", error);
      toast.error("تعذر تحميل البيانات البنكية");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchBank();
  }, []);

  const handleSaveBank = async () => {
    if (bank.instapayLink.trim() !== "" && !isValidInstapayLink(bank.instapayLink)) {
      toast.error("رابط إنستاباي لازم يكون رابط https من ipn.eg أو instapay.com.eg");
      return;
    }
    try {
      setSavingBank(true);
      await apiClient.updateSystemSettings([
        { key: BANK_DETAILS_KEY, value: JSON.stringify(bank) },
      ]);
      toast.success("تم تحديث البيانات البنكية");
      await fetchBank();
    } catch (error: unknown) {
      console.error("Error saving bank details:", error);
      toast.error("تعذر حفظ البيانات البنكية");
    } finally {
      setSavingBank(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Platform bank details — shown to customers paying cabin deposits into escrow */}
      <Card className="border-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Landmark className="h-5 w-5" /> البيانات البنكية للمنصة
          </CardTitle>
          <CardDescription>
            بيانات الحساب اللي العملاء بيحوّلوا عليها ثمن الطلبات والعربون وشحن المحفظة، وبيسدّد عليها الموردين فواتير العمولة.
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
          {bank.instapayLink.trim() !== "" &&
            (isValidInstapayLink(bank.instapayLink) ? (
              <div className="flex items-center gap-4 rounded-lg border p-4">
                <div className="rounded-md bg-white p-2">
                  <QRCodeSVG value={bank.instapayLink.trim()} size={112} />
                </div>
                <p className="text-sm text-muted-foreground">
                  ده الـ QR اللي العميل هيشوفه جنب زرار «ادفع بإنستاباي». امسحه بموبايلك واتأكد إنه بيفتح صفحة الدفع الصح قبل الحفظ.
                </p>
              </div>
            ) : (
              <p className="text-sm text-red-600">
                الرابط ده مش رابط إنستاباي صالح — لازم يبدأ بـ https://ipn.eg أو يكون على instapay.com.eg.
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
        emptyMessage="مفيش إعدادات نظام تانية — كل الإعدادات ليها تاب خاص فوق."
      />
    </div>
  );
}
