"use client";

import { useEffect, useState } from "react";
import { Award, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DateText, EmptyState, ErrorState, LoadingState, PageHeader, ResponsiveTable, Section, StatCard, useConfirm } from "@/components/admin";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { useAsync } from "@/lib/use-async";
import { isStaleSettingsError, settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { FOUNDING_KEYS, FOUNDING_KIND_AR, FOUNDING_NUMBER_FIELDS, type FoundingKind } from "@/lib/founding";
import Link from "next/link";

const KEYS = Object.values(FOUNDING_KEYS);

/**
 * «التجار المؤسسون» — the founding-partners programme: switch it on (off by default), set how many
 * suppliers and factories per country and for how many months, see the seats used, and grant or revoke
 * by hand. With the switch and «المنح التلقائي» on, the first approved accounts of each kind in every
 * country become founding traders automatically (docs/OPEN_MARKET.md). No deploy needed.
 */
export default function FoundingPartnersPage() {
  const overview = useAsync(() => apiClient.getFoundingOverview(), []);
  const reg = useAsync(() => apiClient.getRegistryValues(KEYS), []);
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const { confirm, confirmDialog } = useConfirm();

  useEffect(() => {
    if (reg.data && !form) setForm(reg.data.values);
  }, [reg.data, form]);

  if (overview.error && !overview.data) return <ErrorState error={overview.error} onRetry={overview.reload} />;
  if (reg.error && !reg.data) return <ErrorState error={reg.error} onRetry={reg.reload} />;
  if (!overview.data || !form || !reg.data) return <LoadingState variant="detail" />;
  const ov = overview.data;

  const isOn = (k: string) => form[k] === "1" || form[k] === "true";
  const setFlag = (k: string, v: boolean) => setForm({ ...form, [k]: v ? "1" : "0" });

  const save = async () => {
    setSaving(true);
    try {
      await apiClient.updateUnifiedSettings(form, reg.data!.versions);
      toast.success("تم حفظ الإعدادات");
      await Promise.all([reg.reload(), overview.reload()]);
      setForm(null);
    } catch (e) {
      toast.error(settingsSaveErrorMessage(e, apiErrorText(e)));
      if (isStaleSettingsError(e)) {
        await reg.reload();
        setForm(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      await overview.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  const picked = ov.candidates.find((c) => `${c.traderId}:${c.kind}` === pick);

  return (
    <div className="space-y-5">
      {confirmDialog}
      <PageHeader
        title="التجار المؤسسون"
        description="أوائل الموردين والمصانع المعتمدين في كل دولة يصيرون «تجار مؤسسين»: المورد يأخذ اشتراكًا مجانيًا وأولوية في الطلبات الجديدة وشارة، والمصنع يأخذ شارة وأولوية بين المصانع المتساوية في السعر. مغلق افتراضيًا."
      />

      <Section title="الإعدادات" icon={<Award />}>
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <Switch id="founding-enabled" checked={isOn(FOUNDING_KEYS.enabled)} onCheckedChange={(v) => setFlag(FOUNDING_KEYS.enabled, v)} aria-label="تفعيل برنامج التجار المؤسسين" />
            <div>
              <Label htmlFor="founding-enabled">تفعيل البرنامج</Label>
              <p className="text-xs text-muted-foreground">عند الإيقاف لا يُمنح أحد تلقائيًا، وتظل الشارات والمنح اليدوية السابقة تعمل.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Switch id="founding-auto" checked={isOn(FOUNDING_KEYS.autoAssign)} onCheckedChange={(v) => setFlag(FOUNDING_KEYS.autoAssign, v)} aria-label="المنح التلقائي عند الاعتماد" />
            <div>
              <Label htmlFor="founding-auto">المنح التلقائي عند الاعتماد</Label>
              <p className="text-xs text-muted-foreground">أول الحسابات المعتمدة (الموثّقة) من كل نوع تصير تاجرًا مؤسسًا بترتيب الاعتماد حتى اكتمال العدد.</p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {FOUNDING_NUMBER_FIELDS.map((f) => (
              <div key={f.key} className="space-y-2">
                <Label htmlFor={f.key}>{f.label}</Label>
                <Input
                  id={f.key}
                  dir="ltr"
                  inputMode="numeric"
                  value={form[f.key] ?? ""}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "");
                    setForm({ ...form, [f.key]: raw === "" ? "" : String(Math.min(f.max, Math.max(f.min, Number(raw)))) });
                  }}
                />
                {f.hint ? <p className="text-xs text-muted-foreground">{f.hint}</p> : null}
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <Button disabled={saving} onClick={save}>
              {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              حفظ
            </Button>
          </div>
        </div>
      </Section>

      <Section title="المقاعد المستخدمة">
        {ov.counters.length === 0 ? (
          <p className="text-sm text-muted-foreground">لا توجد دول بها حسابات بعد.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ov.counters.map((c) => (
              <StatCard
                key={`${c.kind}-${c.countryCode}`}
                label={`${FOUNDING_KIND_AR[c.kind]} · ${c.countryCode}`}
                value={`${c.used}/${c.total}`}
                tone={c.total > 0 && c.used >= c.total ? "warning" : undefined}
                hint={c.total > 0 && c.used >= c.total ? "اكتمل العدد" : undefined}
              />
            ))}
          </div>
        )}
      </Section>

      <Section title="منح صفة تاجر مؤسس يدويًا">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-2">
            <Label>الحساب</Label>
            <Select value={pick} onValueChange={setPick}>
              <SelectTrigger><SelectValue placeholder="اختر موردًا أو مصنعًا معتمدًا" /></SelectTrigger>
              <SelectContent>
                {ov.candidates.map((c) => (
                  <SelectItem key={`${c.traderId}:${c.kind}`} value={`${c.traderId}:${c.kind}`}>
                    {c.companyName} · {FOUNDING_KIND_AR[c.kind]} · {c.countryCode}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            disabled={!picked || !!busy}
            onClick={() => picked && run("grant", () => apiClient.grantFounding(picked.traderId, picked.kind), "تم منح صفة تاجر مؤسس").then(() => setPick(""))}
          >
            منح
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">يستهلك مقعدًا من عدد دولة الحساب، وتُرفض العملية إذا اكتمل العدد.</p>
      </Section>

      <Section title="التجار المؤسسون الحاليون">
        <ResponsiveTable
          data={ov.partners}
          getRowKey={(p) => `${p.traderId}:${p.kind}`}
          empty={<EmptyState icon={<Award />} title="لا يوجد تجار مؤسسون بعد" description="فعّل البرنامج ليُمنح أوائل المعتمدين تلقائيًا، أو امنح يدويًا من الأعلى." />}
          columns={[
            {
              key: "company",
              header: "الشركة",
              cell: (p) => (
                <Link href={p.kind === "FACTORY" ? `/dashboard/cabin-manufacturers/${p.traderId}` : `/dashboard/traders/${p.traderId}`} className="font-medium text-primary hover:underline">
                  {p.companyName}
                </Link>
              ),
            },
            { key: "kind", header: "النوع", cell: (p) => FOUNDING_KIND_AR[p.kind] },
            { key: "country", header: "الدولة", cell: (p) => p.countryCode },
            { key: "how", header: "طريقة المنح", cell: (p) => (p.auto ? "تلقائي" : "يدوي") },
            { key: "since", header: "منذ", cell: (p) => <DateText value={p.since} /> },
            { key: "until", header: "حتى", cell: (p) => <DateText value={p.until} fallback="—" /> },
            {
              key: "actions",
              header: "",
              cell: (p) => (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!busy}
                  onClick={async () => {
                    const { confirmed } = await confirm({ title: "سحب صفة تاجر مؤسس؟", description: "تُفرَّغ المقعد ويزول الشارة والأولوية. الاشتراك الذي حصل عليه المورد يبقى كما هو.", confirmLabel: "سحب", tone: "destructive" });
                    if (confirmed) void run(`revoke-${p.traderId}-${p.kind}`, () => apiClient.revokeFounding(p.traderId, p.kind as FoundingKind), "تم سحب الصفة");
                  }}
                >
                  سحب
                </Button>
              ),
            },
          ]}
        />
      </Section>
    </div>
  );
}
