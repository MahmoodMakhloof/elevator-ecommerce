"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";

type Setting = { key: string; value: string };

const DEFAULT_KEYS = [
  "company.name",
  "company.tagline",
  "company.logo",
  "site.title",
  "site.description",
  "company.phone",
  "company.email",
  "company.website",
  "company.address",
  "social.facebook",
  "social.linkedin",
  "social.instagram",
  "social.twitter",
  "social.whatsapp",
];

export default function SettingsPage() {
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
        console.error("Failed to load settings", e);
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
          console.error("Failed to upload logo", uploadError);
          alert(`Failed to upload logo: ${uploadError?.message || "Unknown error"}`);
          return;
        }
      }

      // Prepare payload with all settings including company.website
      const payload: Setting[] = DEFAULT_KEYS.map((k) => ({
        key: k,
        value: k === "company.logo" ? logoUrl : (settings[k] || ""),
      }));

      // Validate payload
      if (!payload || payload.length === 0) {
        alert("No settings to save");
        return;
      }

      // Send to backend
      await apiClient.setCompanySettings(payload);
      alert("Settings saved successfully!");
      router.refresh();
    } catch (e: any) {
      console.error("Failed to save settings", e);
      const errorMessage = e?.response?.data?.message || e?.message || "Unknown error occurred";
      alert(`Failed to save settings: ${errorMessage}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6">Loading...</div>;
  }

  return (
    <div className="p-6 space-y-8">
      <h1 className="text-2xl font-bold">Company Settings</h1>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Brand</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-2">
            <span className="text-sm text-slate-600">Name</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.name"] || ""}
              onChange={(e) => updateField("company.name", e.target.value)}
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm text-slate-600">Tagline</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.tagline"] || ""}
              onChange={(e) => updateField("company.tagline", e.target.value)}
            />
          </label>
        </div>
        <div className="space-y-2">
          <span className="text-sm text-slate-600">Logo</span>
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded border border-dashed flex items-center justify-center overflow-hidden bg-white">
              {logoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoPreview}
                  alt="Logo preview"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">No logo</span>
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
                Remove
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Site Meta</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-2 md:col-span-2">
            <span className="text-sm text-slate-600">Site Title</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["site.title"] || ""}
              onChange={(e) => updateField("site.title", e.target.value)}
            />
          </label>
          <label className="space-y-2 md:col-span-2">
            <span className="text-sm text-slate-600">Site Description</span>
            <textarea
              className="border rounded p-2 w-full"
              rows={3}
              value={settings["site.description"] || ""}
              onChange={(e) => updateField("site.description", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Contact</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-2">
            <span className="text-sm text-slate-600">Phone</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.phone"] || ""}
              onChange={(e) => updateField("company.phone", e.target.value)}
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm text-slate-600">Email</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.email"] || ""}
              onChange={(e) => updateField("company.email", e.target.value)}
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm text-slate-600">Website</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.website"] || ""}
              onChange={(e) => updateField("company.website", e.target.value)}
              placeholder="https://example.com"
            />
          </label>
          <label className="space-y-2 md:col-span-2">
            <span className="text-sm text-slate-600">Address</span>
            <input
              className="border rounded p-2 w-full"
              value={settings["company.address"] || ""}
              onChange={(e) => updateField("company.address", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Social Links</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { key: "social.facebook", label: "Facebook" },
            { key: "social.linkedin", label: "LinkedIn" },
            { key: "social.instagram", label: "Instagram" },
            { key: "social.twitter", label: "Twitter" },
            { key: "social.whatsapp", label: "WhatsApp" },
          ].map(({ key, label }) => (
            <label key={key} className="space-y-2">
              <span className="text-sm text-slate-600">{label}</span>
              <input
                className="border rounded p-2 w-full"
                value={settings[key] || ""}
                onChange={(e) => updateField(key, e.target.value)}
              />
            </label>
          ))}
        </div>
      </section>

      <button
        disabled={saving}
        onClick={onSave}
        className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
      >
        {saving ? "Saving..." : "Save Settings"}
      </button>
    </div>
  );
}
