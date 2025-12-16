"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";

type Setting = { key: string; value: string };

const DEFAULT_KEYS = [
  "company.phone",
  "company.email",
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
  const router = useRouter();

  useEffect(() => {
    const load = async () => {
      try {
        const list = await apiClient.getCompanySettings(DEFAULT_KEYS);
        const map: Record<string, string> = {};
        list.forEach((s: Setting) => (map[s.key] = s.value ?? ""));
        setSettings(map);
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
      const payload: Setting[] = DEFAULT_KEYS.map((k) => ({ key: k, value: settings[k] || "" }));
      await apiClient.setCompanySettings(payload);
      alert("Settings saved");
      router.refresh();
    } catch (e) {
      console.error("Failed to save settings", e);
      alert("Failed to save settings");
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
        <h2 className="text-xl font-semibold">Contact</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-2">
            <span className="text-sm text-slate-600">Phone</span>
            <input className="border rounded p-2 w-full" value={settings["company.phone"] || ""} onChange={(e) => updateField("company.phone", e.target.value)} />
          </label>
          <label className="space-y-2">
            <span className="text-sm text-slate-600">Email</span>
            <input className="border rounded p-2 w-full" value={settings["company.email"] || ""} onChange={(e) => updateField("company.email", e.target.value)} />
          </label>
          <label className="space-y-2 md:col-span-2">
            <span className="text-sm text-slate-600">Address</span>
            <input className="border rounded p-2 w-full" value={settings["company.address"] || ""} onChange={(e) => updateField("company.address", e.target.value)} />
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
              <input className="border rounded p-2 w-full" value={settings[key] || ""} onChange={(e) => updateField(key, e.target.value)} />
            </label>
          ))}
        </div>
      </section>

      <button disabled={saving} onClick={onSave} className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50">
        {saving ? "Saving..." : "Save Settings"}
      </button>
    </div>
  );
}
