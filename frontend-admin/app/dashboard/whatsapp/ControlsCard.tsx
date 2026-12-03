"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { AlertTriangle, BellRing, Clock, Loader2, Save, Send, SlidersHorizontal } from "lucide-react";
import { apiClient, type WhatsAppConfig, type WhatsAppStatus } from "@/lib/api/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format/format";
import { errorMessage } from "./whatsapp-utils";

type NumericKey = "dailyProactiveCap" | "maxPerMinute" | "handoffHours";

const NUMERIC_FIELDS: Array<{ key: NumericKey; label: string; hint: string; min: number; max: number }> = [
  {
    key: "dailyProactiveCap",
    label: "أقصى عدد إشعارات في اليوم",
    hint: "إجمالي الإشعارات التي تُرسل إلى الموردين في اليوم (من 10 إلى 1000).",
    min: 10,
    max: 1000,
  },
  {
    key: "maxPerMinute",
    label: "أقصى عدد رسائل في الدقيقة",
    hint: "كل الرسائل الصادرة من الرقم في الدقيقة الواحدة (من 1 لـ 20).",
    min: 1,
    max: 20,
  },
  {
    key: "handoffHours",
    label: "مدة استلام الموظف (بالساعات)",
    hint: "بعد أن يرد موظف، يصمت البوت خلال هذه المدة ثم يعود إلى الرد تلقائيًا (من 1 إلى 72).",
    min: 1,
    max: 72,
  },
];

type Draft = Record<NumericKey, string>;

const toDraft = (config: WhatsAppConfig): Draft => ({
  dailyProactiveCap: String(config.dailyProactiveCap),
  maxPerMinute: String(config.maxPerMinute),
  handoffHours: String(config.handoffHours),
});

function fieldError(value: string, min: number, max: number): string | null {
  if (!/^\d+$/.test(value.trim())) return "اكتب رقم صحيح";
  const n = Number(value);
  if (n < min || n > max) return `يجب أن تكون القيمة بين ${min} و ${max}`;
  return null;
}

interface Props {
  status: WhatsAppStatus;
  onConfig: (config: WhatsAppConfig) => void;
}

export function ControlsCard({ status, onConfig }: Props) {
  const { config, stats } = status;
  // The draft is only seeded from the server when nothing is being edited, so
  // the background status poll never wipes out what the admin is typing.
  const [draft, setDraft] = useState<Draft | null>(null);
  const [savingNumbers, setSavingNumbers] = useState(false);
  const [togglePending, setTogglePending] = useState<string | null>(null);

  const values = draft ?? toDraft(config);
  const errors = Object.fromEntries(
    NUMERIC_FIELDS.map((f) => [f.key, fieldError(values[f.key], f.min, f.max)]),
  ) as Record<NumericKey, string | null>;
  const hasErrors = Object.values(errors).some(Boolean);
  const dirty = draft !== null && NUMERIC_FIELDS.some((f) => values[f.key].trim() !== String(config[f.key]));

  const toggle = async (key: "botEnabled" | "notificationsEnabled", next: boolean) => {
    setTogglePending(key);
    try {
      onConfig(await apiClient.updateWhatsAppConfig({ [key]: next }));
      toast.success(
        key === "botEnabled"
          ? next ? "تم تشغيل البوت" : "تم إيقاف البوت"
          : next ? "تم تشغيل الإشعارات" : "تم إيقاف الإشعارات",
      );
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر حفظ الإعداد"));
    } finally {
      setTogglePending(null);
    }
  };

  const saveNumbers = async () => {
    if (hasErrors) return;
    setSavingNumbers(true);
    try {
      const saved = await apiClient.updateWhatsAppConfig({
        dailyProactiveCap: Number(values.dailyProactiveCap),
        maxPerMinute: Number(values.maxPerMinute),
        handoffHours: Number(values.handoffHours),
      });
      onConfig(saved);
      setDraft(null);
      toast.success("تم حفظ الحدود");
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر حفظ الحدود"));
    } finally {
      setSavingNumbers(false);
    }
  };

  const statTiles = [
    { label: "أُرسلت اليوم", value: stats.sentToday, icon: Send },
    { label: "إشعارات اليوم", value: stats.proactiveToday, icon: BellRing, suffix: ` / ${formatNumber(config.dailyProactiveCap)}` },
    { label: "في الانتظار", value: stats.queued, icon: Clock },
    { label: "فشل آخر 24 ساعة", value: stats.failed24h, icon: AlertTriangle, danger: stats.failed24h > 0 },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {statTiles.map(({ label, value, icon: Icon, suffix, danger }) => (
          <Card key={label} className="gap-2 border-2 py-4">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4">
              <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
              <Icon className={cn("h-4 w-4 text-muted-foreground", danger && "text-destructive")} />
            </CardHeader>
            <CardContent className="px-4">
              <div className={cn("text-2xl font-bold", danger && "text-destructive")}>
                {formatNumber(value)}
                {suffix && (
                  <span className="text-sm font-normal text-muted-foreground">
                    {suffix}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <SlidersHorizontal className="h-5 w-5" />
            التحكم والحدود
          </CardTitle>
          <CardDescription>
            مفاتيح الإيقاف تعمل فورًا. الحدود تحمي الرقم من الحظر، فلا ترفعها إلا عند الحاجة الفعلية.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                {
                  key: "botEnabled" as const,
                  label: "البوت بيرد على العملاء",
                  hint: "إذا أُغلق، تنتظر الرسائل الجديدة رد موظف من هنا.",
                },
                {
                  key: "notificationsEnabled" as const,
                  label: "إشعارات الموردين",
                  hint: "إذا أُغلقت، لن يُرسل أي إشعار إلى الموردين على واتساب.",
                },
              ]
            ).map(({ key, label, hint }) => (
              <div key={key} className="flex items-start justify-between gap-4 rounded-lg border p-4">
                <div className="space-y-1">
                  <Label htmlFor={`wa-${key}`} className="text-sm font-semibold">
                    {label}
                  </Label>
                  <p className="text-xs text-muted-foreground">{hint}</p>
                </div>
                <div className="flex items-center gap-2">
                  {togglePending === key && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                  <Switch
                    id={`wa-${key}`}
                    checked={config[key]}
                    disabled={togglePending !== null}
                    onCheckedChange={(next) => void toggle(key, next)}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {NUMERIC_FIELDS.map((f) => (
              <div key={f.key} className="space-y-2">
                <Label htmlFor={`wa-${f.key}`}>{f.label}</Label>
                <Input
                  id={`wa-${f.key}`}
                  type="number"
                  inputMode="numeric"
                  min={f.min}
                  max={f.max}
                  step={1}
                  dir="ltr"
                  value={values[f.key]}
                  aria-invalid={Boolean(errors[f.key])}
                  onChange={(e) => setDraft({ ...values, [f.key]: e.target.value })}
                />
                <p className={cn("text-xs", errors[f.key] ? "text-destructive" : "text-muted-foreground")}>
                  {errors[f.key] ?? f.hint}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            {draft !== null && (
              <Button variant="ghost" onClick={() => setDraft(null)} disabled={savingNumbers}>
                تراجع
              </Button>
            )}
            <Button onClick={saveNumbers} disabled={!dirty || hasErrors || savingNumbers}>
              {savingNumbers ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              حفظ الحدود
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
