"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";

type Setting = { key: string; value: string };

// These keys feed the company header on generated invoices and delivery notes.
const DEFAULT_KEYS = [
  "company.name",
  "company.tagline",
  "company.logo",
  "company.phone",
  "company.email",
  "company.website",
  "company.address",
];

export default function CompanySettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");
  const router = useRouter();

  useEffect(() => {
    const load = async () => {
      try {
        const list = await apiClient.getCompanySettings(DEFAULT_KEYS);
        const map: Record<string, string> = {};
        list.forEach((s: Setting) => (map[s.key] = s.value ?? ""));
        setSettings(map);
        if (map["company.logo"]) {
          setLogoPreview(map["company.logo"]);
        }
      } catch (e) {
        console.error("تعذر تحميل الإعدادات", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const updateField = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const onSave = async () => {
    setSaving(true);
    try {
      let logoUrl = settings["company.logo"] || "";

      if (logoFile) {
        try {
          const uploadResult = await apiClient.uploadImage(logoFile);
          logoUrl = uploadResult?.url || uploadResult;
          setSettings((prev) => ({ ...prev, "company.logo": logoUrl }));
        } catch (uploadError: any) {
          console.error("تعذر رفع الشعار", uploadError);
          alert(`تعذر رفع الشعار: ${uploadError?.message || "خطأ غير معروف"}`);
          return;
        }
      }

      const payload: Setting[] = DEFAULT_KEYS.map((k) => ({
        key: k,
        value: k === "company.logo" ? logoUrl : (settings[k] || ""),
      }));

      await apiClient.setCompanySettings(payload);
      alert("تم حفظ الإعدادات بنجاح!");
      router.refresh();
    } catch (e: any) {
      console.error("تعذر حفظ الإعدادات", e);
      const errorMessage = e?.response?.data?.message || e?.message || "حدث خطأ غير معروف";
      alert(`تعذر حفظ الإعدادات: ${errorMessage}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6">جارٍ التحميل...</div>;
  }

  return (
    <div className="p-6 space-y-8">
      <h1 className="text-2xl font-bold">بيانات الشركة</h1>
      <p className="text-sm text-slate-500">
        تظهر على الفواتير وأذون التسليم.
      </p>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">العلامة التجارية</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-2">
            <span className="text-sm text-slate-600">الاسم</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.name"] || ""}
              onChange={(e) => updateField("company.name", e.target.value)}
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm text-slate-600">العبارة التعريفية</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.tagline"] || ""}
              onChange={(e) => updateField("company.tagline", e.target.value)}
            />
          </label>
        </div>
        <div className="space-y-2">
          <span className="text-sm text-slate-600">الشعار</span>
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded border border-dashed flex items-center justify-center overflow-hidden bg-white">
              {logoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoPreview}
                  alt="معاينة الشعار"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">لا يوجد شعار</span>
              )}
            </div>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setLogoFile(file);
                setLogoPreview(URL.createObjectURL(file));
              }}
              className="border rounded p-2"
            />
            {logoPreview && (
              <button
                type="button"
                className="text-sm text-red-600"
                onClick={() => {
                  setLogoPreview("");
                  setLogoFile(null);
                  setSettings((prev) => ({ ...prev, "company.logo": "" }));
                }}
              >
                إزالة
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">التواصل</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-2">
            <span className="text-sm text-slate-600">الهاتف</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.phone"] || ""}
              onChange={(e) => updateField("company.phone", e.target.value)}
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm text-slate-600">البريد الإلكتروني</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.email"] || ""}
              onChange={(e) => updateField("company.email", e.target.value)}
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm text-slate-600">الموقع الإلكتروني</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.website"] || ""}
              onChange={(e) => updateField("company.website", e.target.value)}
              placeholder="https://example.com"
            />
          </label>
          <label className="space-y-2 md:col-span-2">
            <span className="text-sm text-slate-600">العنوان</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.address"] || ""}
              onChange={(e) => updateField("company.address", e.target.value)}
            />
          </label>
        </div>
      </section>

      <button
        disabled={saving}
        onClick={onSave}
        className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
      >
        {saving ? "جارٍ الحفظ..." : "حفظ الإعدادات"}
      </button>
    </div>
  );
}
