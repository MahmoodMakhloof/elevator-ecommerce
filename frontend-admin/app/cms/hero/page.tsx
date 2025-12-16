"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";

interface HeroForm {
  slogan: string;
  description: string;
  bannerImage: string;
  ctaText: string;
  ctaUrl: string;
  isActive: boolean;
}

export default function HeroPage() {
  const [form, setForm] = useState<HeroForm>({
    slogan: "",
    description: "",
    bannerImage: "",
    ctaText: "",
    ctaUrl: "",
    isActive: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const hero = await apiClient.getHeroSection();
        setForm({
          slogan: hero?.slogan || "",
          description: hero?.description || "",
          bannerImage: hero?.bannerImage || "",
          ctaText: hero?.ctaText || "",
          ctaUrl: hero?.ctaUrl || "",
          isActive: hero?.isActive ?? true,
        });
      } catch (e) {
        console.error("Failed to load hero section", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const updateField = (key: keyof HeroForm, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const onSave = async () => {
    setSaving(true);
    try {
      await apiClient.updateHeroSection(form);
      alert("Hero updated");
    } catch (e) {
      console.error("Failed to save hero", e);
      alert("Failed to save hero");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6">Loading...</div>;
  }

  return (
    <div className="p-6 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Hero Section</h1>
          <p className="text-sm text-slate-500">Manage the landing hero headline, description, background, and CTA.</p>
        </div>
        <button
          onClick={onSave}
          disabled={saving}
          className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <label className="space-y-2 block">
            <span className="text-sm text-slate-600">Slogan / Title</span>
            <input
              className="border rounded p-2 w-full"
              value={form.slogan}
              onChange={(e) => updateField("slogan", e.target.value)}
            />
          </label>

          <label className="space-y-2 block">
            <span className="text-sm text-slate-600">Description</span>
            <textarea
              rows={4}
              className="border rounded p-2 w-full"
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-2 block">
              <span className="text-sm text-slate-600">CTA Text</span>
              <input
                className="border rounded p-2 w-full"
                value={form.ctaText}
                onChange={(e) => updateField("ctaText", e.target.value)}
              />
            </label>
            <label className="space-y-2 block">
              <span className="text-sm text-slate-600">CTA URL</span>
              <input
                className="border rounded p-2 w-full"
                value={form.ctaUrl}
                onChange={(e) => updateField("ctaUrl", e.target.value)}
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => updateField("isActive", e.target.checked)}
              className="h-4 w-4"
            />
            Active
          </label>
        </div>

        <div className="space-y-4">
          <label className="space-y-2 block">
            <span className="text-sm text-slate-600">Banner Image URL</span>
            <input
              className="border rounded p-2 w-full"
              value={form.bannerImage}
              onChange={(e) => updateField("bannerImage", e.target.value)}
              placeholder="https://..."
            />
          </label>
          {form.bannerImage && (
            <div className="border rounded-lg overflow-hidden">
              {/* Basic preview to confirm URL is correct */}
              <img src={form.bannerImage} alt="Hero background" className="w-full h-64 object-cover" />
            </div>
          )}
          <p className="text-sm text-slate-500">
            Provide a full image URL. Upload support can be added later if needed.
          </p>
        </div>
      </div>
    </div>
  );
}
