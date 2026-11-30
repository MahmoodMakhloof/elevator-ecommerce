"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import type {
  CreateProjectPayload,
  DoorType,
  MachineType,
  ControlType,
  CabinType,
  OriginPreference,
} from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "react-hot-toast";
import { useI18n } from "@/lib/i18n";
import {
  cabinTypeOptions,
  controlTypeOptions,
  doorTypeOptions,
  machineTypeOptions,
  originOptions as originOptionList,
} from "@/lib/projects/spec-labels";
import {
  Building2,
  SlidersHorizontal,
  ClipboardCheck,
  ArrowRight,
  Check,
  Loader2,
} from "lucide-react";

type Step = 1 | 2 | 3;

export function ProjectForm({
  defaultValues,
  onSubmitOverride,
  submitLabel,
}: {
  defaultValues?: Partial<CreateProjectPayload>;
  /** Guest BOM tool (/projects/tool): handle the specs locally instead of creating a project. */
  onSubmitOverride?: (form: CreateProjectPayload) => Promise<void>;
  submitLabel?: string;
}) {
  const router = useRouter();
  const { locale } = useI18n();
  const [step, setStep] = useState<Step>(1);
  const [loading, setLoading] = useState(false);
  const shaftRef = useRef<HTMLDetailsElement>(null);

  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  // Shared with the project page, which renders the same enums read-only.
  const doorTypes = doorTypeOptions(locale);
  const machineTypes = machineTypeOptions(locale);
  const controlTypes = controlTypeOptions(locale);
  const cabinTypes = cabinTypeOptions(locale);
  const originOptions = originOptionList(locale);

  const steps = [
    { n: 1 as Step, label: L("المشروع", "Project"), icon: Building2 },
    { n: 2 as Step, label: L("المواصفات", "Specs"), icon: SlidersHorizontal },
    { n: 3 as Step, label: L("المراجعة", "Review"), icon: ClipboardCheck },
  ];

  const [form, setForm] = useState<CreateProjectPayload>({
    name: defaultValues?.name || "",
    description: defaultValues?.description || "",
    buildingsCount: defaultValues?.buildingsCount ?? 1,
    floorsPerBuilding: defaultValues?.floorsPerBuilding ?? 6,
    elevatorsCount: defaultValues?.elevatorsCount ?? 1,
    spec: {
      capacityKg: defaultValues?.spec?.capacityKg ?? 1000,
      speedMps: defaultValues?.spec?.speedMps ?? 1,
      stops: defaultValues?.spec?.stops ?? 6,
      doorType: defaultValues?.spec?.doorType ?? "SEMI_AUTOMATIC",
      doorOriginPreference: defaultValues?.spec?.doorOriginPreference,
      machineType: defaultValues?.spec?.machineType ?? "GEARED",
      machineOriginPreference: defaultValues?.spec?.machineOriginPreference,
      controlType: defaultValues?.spec?.controlType ?? "PLC",
      features: defaultValues?.spec?.features ?? [],
      cabinType: defaultValues?.spec?.cabinType ?? "STAINLESS",
      notes: defaultValues?.spec?.notes,
      doorWidthCm: defaultValues?.spec?.doorWidthCm,
      floorHeightM: defaultValues?.spec?.floorHeightM,
      pitDepthM: defaultValues?.spec?.pitDepthM,
      overheadM: defaultValues?.spec?.overheadM,
    },
  });

  // No <form> wraps the wizard, so run native validation by hand and open
  // the shaft block when one of its inputs is out of range.
  const shaftValid = () => {
    const el = shaftRef.current;
    if (!el) return true;
    const bad = Array.from(el.querySelectorAll("input")).find((i) => !i.checkValidity());
    if (!bad) return true;
    el.open = true;
    bad.reportValidity();
    return false;
  };

  const handleSubmit = async () => {
    if (!shaftValid()) return;
    setLoading(true);
    if (onSubmitOverride) {
      try {
        await onSubmitOverride(form);
      } finally {
        setLoading(false);
      }
      return;
    }
    try {
      const created = await apiClient.createProject(form);
      toast.success(L("تم إنشاء المشروع بنجاح", "Project created successfully"));
      router.push(`/projects/${created.id}`);
    } catch (error: any) {
      const raw = error?.response?.data?.message;
      const message =
        (Array.isArray(raw) ? raw.join("، ") : raw) ||
        error.message ||
        L("فشل إنشاء المشروع", "Failed to create project");
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const summary = [
    { label: L("المباني", "Buildings"), value: form.buildingsCount },
    { label: L("الطوابق/المبنى", "Floors / Building"), value: form.floorsPerBuilding },
    { label: L("المصاعد", "Elevators"), value: form.elevatorsCount },
    { label: L("الحمولة", "Capacity"), value: `${form.spec.capacityKg} kg` },
    { label: L("السرعة", "Speed"), value: `${form.spec.speedMps} m/s` },
    { label: L("الوقفات", "Stops"), value: form.spec.stops },
  ];

  return (
    <div className="space-y-4">
      {/* Stepper */}
      <div className="rounded-lg border border-border bg-card p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-2 sm:gap-3">
          {steps.map((s, i) => {
            const active = step === s.n;
            const done = step > s.n;
            const Icon = s.icon;
            return (
              <div key={s.n} className="flex flex-1 items-center gap-2 sm:gap-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex size-10 items-center justify-center rounded-lg border transition-all ${
                      active
                        ? "border-transparent bg-electric text-electric-foreground shadow-electric"
                        : done
                          ? "border-success/40 bg-success-soft text-success"
                          : "border-border bg-surface text-muted-foreground"
                    }`}
                  >
                    {done ? (
                      <Check className="size-4" />
                    ) : (
                      <Icon className="size-4" />
                    )}
                  </div>
                  <div className="hidden sm:block">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {L("خطوة", "Step")} {s.n}
                    </p>
                    <span
                      className={`text-sm font-medium ${
                        active ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {s.label}
                    </span>
                  </div>
                </div>
                {i < steps.length - 1 && (
                  <div
                    className={`h-0.5 flex-1 rounded-full transition-colors ${
                      done ? "bg-success/50" : "bg-border"
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Step 1 — Project basics */}
      {step === 1 && (
        <Card>
          <CardContent className="space-y-5 p-4">
            <div className="flex items-center gap-3 border-b border-border pb-4">
              <div className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
                <Building2 className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold tracking-tight">
                  {L("تفاصيل المشروع", "Project details")}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {L(
                    "أساسيات المبنى والنطاق.",
                    "Building basics and scope."
                  )}
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">{L("اسم المشروع", "Project name")}</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
                placeholder={L("برج سكني - المنطقة أ", "Residential tower - Zone A")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">{L("الوصف", "Description")}</Label>
              <Textarea
                id="description"
                value={form.description}
                onChange={(e) =>
                  setForm((s) => ({ ...s, description: e.target.value }))
                }
                placeholder={L(
                  "أي معلومات إضافية عن المشروع (الموقع، القيود، إلخ)",
                  "Any additional info about the project (site, constraints, etc.)"
                )}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>{L("المباني", "Buildings")}</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.buildingsCount}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      buildingsCount: Number(e.target.value || 1),
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>{L("الطوابق / المبنى", "Floors / Building")}</Label>
                <Input
                  type="number"
                  min={2}
                  value={form.floorsPerBuilding}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      floorsPerBuilding: Number(e.target.value || 2),
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>{L("المصاعد", "Elevators")}</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.elevatorsCount}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      elevatorsCount: Number(e.target.value || 1),
                    }))
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2 — Specifications */}
      {step === 2 && (
        <Card>
          <CardContent className="space-y-5 p-4">
            <div className="flex items-center gap-3 border-b border-border pb-4">
              <div className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
                <SlidersHorizontal className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold tracking-tight">
                  {L("المواصفات الفنية", "Technical specifications")}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {L(
                    "تفاصيل المصعد التي تحدد قائمة المواد.",
                    "Elevator details that drive the bill of materials."
                  )}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>{L("الحمولة (كجم)", "Capacity (kg)")}</Label>
                <Input
                  type="number"
                  min={320}
                  value={form.spec.capacityKg}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      spec: { ...s.spec, capacityKg: Number(e.target.value || 320) },
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>{L("السرعة (م/ث)", "Speed (m/s)")}</Label>
                <Input
                  type="number"
                  step={0.1}
                  min={0.5}
                  value={form.spec.speedMps}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      spec: { ...s.spec, speedMps: Number(e.target.value || 1) },
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>{L("الوقفات", "Stops")}</Label>
                <Input
                  type="number"
                  min={2}
                  value={form.spec.stops}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      spec: { ...s.spec, stops: Number(e.target.value || 2) },
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>{L("نوع الباب", "Door type")}</Label>
                <Select
                  value={form.spec.doorType}
                  onValueChange={(value: DoorType) =>
                    setForm((s) => ({ ...s, spec: { ...s.spec, doorType: value } }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {doorTypes.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>{L("بلد منشأ الباب", "Door origin preference")}</Label>
                <Select
                  value={form.spec.doorOriginPreference || "__any__"}
                  onValueChange={(value: string) =>
                    setForm((s) => ({
                      ...s,
                      spec: {
                        ...s.spec,
                        doorOriginPreference:
                          value === "__any__"
                            ? (undefined as OriginPreference | undefined)
                            : (value as OriginPreference),
                      },
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder={L("أي منشأ", "Any origin")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__any__">{L("أي", "Any")}</SelectItem>
                    {originOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>{L("نوع الكابينة", "Cabin type")}</Label>
                <Select
                  value={form.spec.cabinType}
                  onValueChange={(value: CabinType) =>
                    setForm((s) => ({ ...s, spec: { ...s.spec, cabinType: value } }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {cabinTypes.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>{L("نوع الماكينة", "Machine type")}</Label>
                <Select
                  value={form.spec.machineType}
                  onValueChange={(value: MachineType) =>
                    setForm((s) => ({ ...s, spec: { ...s.spec, machineType: value } }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {machineTypes.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>{L("بلد منشأ الماكينة", "Machine origin preference")}</Label>
                <Select
                  value={form.spec.machineOriginPreference || "__any__"}
                  onValueChange={(value: string) =>
                    setForm((s) => ({
                      ...s,
                      spec: {
                        ...s.spec,
                        machineOriginPreference:
                          value === "__any__"
                            ? (undefined as OriginPreference | undefined)
                            : (value as OriginPreference),
                      },
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder={L("أي منشأ", "Any origin")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__any__">{L("أي", "Any")}</SelectItem>
                    {originOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>{L("نوع التحكم", "Control type")}</Label>
                <Select
                  value={form.spec.controlType}
                  onValueChange={(value: ControlType) =>
                    setForm((s) => ({ ...s, spec: { ...s.spec, controlType: value } }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {controlTypes.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <details ref={shaftRef} className="rounded-lg border border-border p-4">
              <summary className="cursor-pointer text-sm font-medium text-foreground">
                {L("مقاسات البئر (اختياري)", "Shaft dimensions (optional)")}
              </summary>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {([
                  ["doorWidthCm", L("عرض الباب (سم)", "Door width (cm)"), 80, 1, 50, 300],
                  ["floorHeightM", L("ارتفاع الدور (م)", "Floor height (m)"), 3, "any", 2, 10],
                  ["pitDepthM", L("عمق البئر (م)", "Pit depth (m)"), 1.4, "any", 0.3, 5],
                  ["overheadM", L("ارتفاع أعلى البئر (م)", "Overhead (m)"), 4, "any", 2, 8],
                ] as const).map(([key, label, placeholder, step, min, max]) => (
                  <div key={key} className="space-y-2">
                    <Label htmlFor={key}>{label}</Label>
                    <Input
                      id={key}
                      type="number"
                      inputMode="decimal"
                      step={step}
                      min={min}
                      max={max}
                      placeholder={String(placeholder)}
                      value={form.spec[key] ?? ""}
                      onChange={(e) =>
                        setForm((s) => ({
                          ...s,
                          spec: {
                            ...s.spec,
                            [key]: e.target.value === "" ? undefined : Number(e.target.value),
                          },
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            </details>

            <div className="space-y-2">
              <Label>{L("ملاحظات", "Notes")}</Label>
              <Textarea
                value={form.spec.notes || ""}
                onChange={(e) =>
                  setForm((s) => ({
                    ...s,
                    spec: { ...s.spec, notes: e.target.value },
                  }))
                }
                placeholder={L(
                  "أي متطلبات أو ملاحظات خاصة لهذه المجموعة من المصاعد.",
                  "Any special requirements or notes for this elevator group."
                )}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3 — Review */}
      {step === 3 && (
        <Card>
          <CardContent className="space-y-5 p-4">
            <div className="flex items-center gap-3 border-b border-border pb-4">
              <div className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
                <ClipboardCheck className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold tracking-tight">
                  {L("ملخص المشروع", "Project summary")}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {L(
                    "راجع البيانات قبل إنشاء المشروع.",
                    "Review the data before creating the project."
                  )}
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-electric/20 bg-electric/5 p-5">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {L("اسم المشروع", "Project name")}
              </p>
              <p className="mt-1 text-lg font-semibold tracking-tight">
                {form.name || "—"}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {summary.map((s) => (
                <div
                  key={s.label}
                  className="rounded-lg border border-border bg-card p-4"
                >
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    {s.label}
                  </p>
                  <p className="mt-1 font-semibold">{s.value}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Nav */}
      <div className="flex items-center justify-between border-t border-border pt-6">
        <Button
          variant="ghost"
          disabled={step === 1 || loading}
          onClick={() => setStep((s) => (s === 1 ? 1 : ((s - 1) as Step)))}
        >
          {L("رجوع", "Back")}
        </Button>
        {step < 3 ? (
          <Button
            variant="electric"
            disabled={loading || !form.name}
            onClick={() => {
              if (step === 2 && !shaftValid()) return;
              setStep((s) => ((s + 1) as Step));
            }}
          >
            {L("التالي", "Next")}
            <ArrowRight className="size-4 rtl:rotate-180" />
          </Button>
        ) : (
          <Button
            variant="electric"
            size="lg"
            disabled={loading}
            onClick={handleSubmit}
          >
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {L("جاري الإنشاء...", "Creating...")}
              </>
            ) : (
              <>
                <Check className="size-4" />
                {submitLabel ?? L("إنشاء المشروع", "Create project")}
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
