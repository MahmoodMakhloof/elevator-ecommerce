"use client";

import { settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { useMemo, useRef, useState } from "react";
import Image from "next/image";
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
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Loader2, Save, Upload, X } from "lucide-react";

export interface SettingDefinition {
  key: string;
  tab: string | null;
  type: string;
  label: string;
  description: string | null;
  placeholder: string | null;
  /** Inclusive bounds for type "number" (the backend enforces them on save). */
  min?: number | null;
  max?: number | null;
}

interface RegistrySettingsTabProps {
  title: string;
  description: string;
  definitions: SettingDefinition[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onSaved: (values: Record<string, string>, versions?: Record<string, string | null>) => void;
  /** Per-key versions the values were loaded with (lost-update protection). */
  versions?: Record<string, string | null>;
  dirty: boolean;
}

/**
 * Renders one tab of the settings screen straight from the backend registry —
 * no field list lives here, so adding a setting server-side makes it appear
 * without touching this file.
 */
export function RegistrySettingsTab({
  title,
  description,
  definitions,
  values,
  onChange,
  onSaved,
  versions,
  dirty,
}: RegistrySettingsTabProps) {
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const tabValues = useMemo(() => {
    const subset: Record<string, string> = {};
    definitions.forEach((d) => (subset[d.key] = values[d.key] ?? ""));
    return subset;
  }, [definitions, values]);

  const save = async () => {
    setSaving(true);
    try {
      const expected: Record<string, string | null> = {};
      for (const key of Object.keys(tabValues)) if (versions && key in versions) expected[key] = versions[key];
      const result = await apiClient.updateUnifiedSettings(tabValues, versions ? expected : undefined);
      onSaved(result.values ?? tabValues, result.versions);
      toast.success("تم حفظ الإعدادات");
    } catch (error) {
      // The backend validates against the same registry, so its message names
      // the offending field; a 409 asks the admin to reload (Arabic + English).
      toast.error(settingsSaveErrorMessage(error, "تعذّر حفظ الإعدادات"));
    } finally {
      setSaving(false);
    }
  };

  const uploadImage = async (key: string, file: File) => {
    setUploadingKey(key);
    try {
      const result = await apiClient.uploadImage(file);
      const url = typeof result === "string" ? result : result?.url;
      if (!url) throw new Error("no url");
      onChange(key, url);
      toast.success("تم رفع الصورة — اضغط حفظ للتأكيد");
    } catch {
      toast.error("تعذّر رفع الصورة");
    } finally {
      setUploadingKey(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1.5">
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <Button onClick={save} disabled={saving || !dirty}>
          {saving ? (
            <Loader2 className="me-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="me-2 h-4 w-4" />
          )}
          {dirty ? "حفظ التعديلات" : "لا توجد تعديلات"}
        </Button>
      </CardHeader>

      <CardContent className="grid gap-6 md:grid-cols-2">
        {definitions.map((definition) => {
          const value = values[definition.key] ?? "";
          const isWide =
            definition.type === "textarea" || definition.type === "image";

          return (
            <div
              key={definition.key}
              className={`space-y-2 ${isWide ? "md:col-span-2" : ""}`}
            >
              <Label htmlFor={definition.key}>{definition.label}</Label>

              {definition.type === "boolean" ? (
                <div className="flex items-center gap-3">
                  <Switch
                    id={definition.key}
                    checked={value === "1"}
                    onCheckedChange={(checked) =>
                      onChange(definition.key, checked ? "1" : "0")
                    }
                    aria-label={definition.label}
                  />
                  <span className="text-sm text-muted-foreground">
                    {value === "1" ? "مفعّل" : "غير مفعّل"}
                  </span>
                </div>
              ) : definition.type === "textarea" ? (
                <Textarea
                  id={definition.key}
                  value={value}
                  rows={2}
                  placeholder={definition.placeholder ?? ""}
                  onChange={(e) => onChange(definition.key, e.target.value)}
                />
              ) : definition.type === "image" ? (
                <div className="flex items-center gap-4">
                  {value ? (
                    <div className="relative h-16 w-16 overflow-hidden rounded-lg border bg-qr-surface">
                      <Image
                        src={value}
                        alt={definition.label}
                        fill
                        sizes="64px"
                        className="object-contain"
                      />
                    </div>
                  ) : null}
                  <input
                    ref={(el) => {
                      fileInputs.current[definition.key] = el;
                    }}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void uploadImage(definition.key, file);
                      e.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadingKey === definition.key}
                    onClick={() => fileInputs.current[definition.key]?.click()}
                  >
                    {uploadingKey === definition.key ? (
                      <Loader2 className="me-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="me-2 h-4 w-4" />
                    )}
                    {value ? "تغيير الصورة" : "رفع صورة"}
                  </Button>
                  {value ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => onChange(definition.key, "")}
                    >
                      <X className="me-2 h-4 w-4" />
                      إزالة
                    </Button>
                  ) : null}
                </div>
              ) : (
                <Input
                  id={definition.key}
                  value={value}
                  placeholder={definition.placeholder ?? ""}
                  inputMode={definition.type === "number" ? "decimal" : undefined}
                  aria-describedby={
                    definition.description ? `${definition.key}-help` : undefined
                  }
                  // Phones, emails and links are Latin-script even on an RTL
                  // page; forcing LTR keeps a leading + or https:// readable.
                  dir={definition.type === "text" ? undefined : "ltr"}
                  onChange={(e) => onChange(definition.key, e.target.value)}
                />
              )}

              {definition.description ? (
                <p
                  id={`${definition.key}-help`}
                  className="text-xs text-muted-foreground"
                >
                  {definition.description}
                  {definition.type === "number" &&
                  definition.min != null &&
                  definition.max != null
                    ? ` (من ${definition.min} إلى ${definition.max})`
                    : ""}
                </p>
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
