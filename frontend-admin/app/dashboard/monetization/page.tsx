"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, CircleDashed, Lock, LockOpen, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "react-hot-toast";
import { useAsync } from "@/lib/use-async";
import { apiClient } from "@/lib/api/client";
import { settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, LoadingState, PageHeader, Section, StatCard, usePrompt } from "@/components/admin";
import {
  STEP_LABELS,
  closedValue,
  confirmationRequired,
  monetizationApi,
  openValue,
  type GateRow,
  type SwitchRow,
} from "@/lib/monetization";

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");

function gateValue(g: GateRow) {
  if (g.value === null) return "لا توجد بيانات";
  return g.unit === "percent" ? `${n(g.value)}%` : g.unit === "minutes" ? `${n(g.value)} دقيقة` : `${n(g.value)} طابور`;
}
function gateTarget(g: GateRow) {
  const v = g.unit === "percent" ? `${n(g.threshold)}%` : g.unit === "minutes" ? `${n(g.threshold)} دقيقة` : `${n(g.threshold)} طابور`;
  return `${g.op === "<=" ? "حتى" : "من"} ${v}`;
}
const GATE_TONE: Record<GateRow["status"], string> = { PASS: "text-success", FAIL: "text-destructive", NO_DATA: "text-muted-foreground" };
const GATE_LABEL: Record<GateRow["status"], string> = { PASS: "متحقق", FAIL: "غير متحقق", NO_DATA: "لا توجد بيانات كافية" };

/**
 * «جاهزية الربح» — for each profit switch: is there a way to pay, has the earliest date
 * arrived, do its gates pass (first-offer time, supplier response rate, traders with a
 * confirmed deal, ops review deadline) and where it sits in the recommended order.
 * Advisory, never blocking: opening early or with unmet gates needs a typed confirmation
 * that is audit-logged (docs/MONEY.md §4). Gate numbers come from the growth KPIs and the
 * ops inbox; "no data" is shown as such and never counts as a pass.
 */
export default function MonetizationPage() {
  const { data, error, loading, reload } = useAsync(() => monetizationApi.readiness(), []);
  const [date, setDate] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { prompt, dialog } = usePrompt();

  if (loading && !data) return <LoadingState variant="page" />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;

  const byOrder = data.recommendedOrder.map((id) => data.switches.find((s) => s.id === id)!).filter(Boolean);
  const gateById = new Map(data.gates.map((g) => [g.id, g]));

  const save = async (values: Record<string, string>, confirmOpen?: string[]): Promise<void> => {
    try {
      await apiClient.updateUnifiedSettings(values, undefined, confirmOpen);
      toast.success("تم الحفظ");
      reload();
    } catch (err) {
      const need = confirmationRequired(err);
      if (!need) {
        toast.error(settingsSaveErrorMessage(err, "تعذّر الحفظ"));
        return;
      }
      const phrases: string[] = [];
      for (const m of need) {
        const typed = await prompt({
          title: "فتح مفتاح ربح قبل جاهزيته؟",
          description: `${m.unmetAr.join("؛ ")}. هذا قرار استرشادي وليس منعًا، لكنه يُسجَّل باسمك في سجل النشاط.`,
          label: `للتأكيد اكتب: ${m.phrase}`,
          dir: "ltr",
          confirmLabel: "افتح المفتاح",
          validate: (v) => (v.trim() === m.phrase ? null : `اكتب النص بالضبط: ${m.phrase}`),
        });
        if (typed === null) return;
        phrases.push(m.phrase);
      }
      await save(values, phrases);
    }
  };

  const toggle = async (s: SwitchRow) => {
    setBusy(s.id);
    try {
      if (s.isOn) await save({ [s.key]: closedValue(s) });
      else {
        const v = openValue(s);
        if (v) await save({ [s.key]: v });
      }
    } finally {
      setBusy(null);
    }
  };

  const currentDate = date ?? data.earliestOpenDate ?? "";

  return (
    <div className="space-y-6">
      {dialog}
      <PageHeader
        title="جاهزية الربح"
        description="لكل مفتاح ربح: هل توجد وسيلة دفع، وهل جاء الموعد، وهل تحققت المؤشرات، وترتيب الفتح الموصى به. استرشادي لا مانع: فتح مفتاح مبكرًا يحتاج تأكيدًا مكتوبًا ويُسجَّل."
        actions={<Button variant="outline" asChild><Link href="/dashboard/settings?tab=all">عتبات المؤشرات في الإعدادات</Link></Button>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="أقرب تاريخ للفتح"
          value={data.dateSet ? data.earliestOpenDate! : "مقفول"}
          icon={data.dateReached ? <LockOpen /> : <Lock />}
          tone={data.dateReached ? "success" : "warning"}
          hint={!data.dateSet ? "الافتراضي: كل المفاتيح مقفولة حتى تحدد تاريخًا" : data.dateReached ? "جاء الموعد" : `باقي ${n(data.daysLeft ?? 0)} يومًا`}
        />
        <StatCard
          label="حساب التحويل البنكي"
          value={data.bankDetailsReady ? "مضبوط" : "غير مضبوط"}
          tone={data.bankDetailsReady ? "success" : "danger"}
          hint="لا يستطيع المورد التحويل بدونه (الإعدادات ← بيانات حساب المنصة)"
        />
        <StatCard label="مفاتيح مفتوحة الآن" value={`${n(data.switches.filter((s) => s.isOn).length)} من ${n(data.switches.length)}`} tone={data.switches.some((s) => s.isOn) ? "warning" : "neutral"} />
      </div>

      <Section title="أقرب تاريخ للفتح" description="الافتراضي فارغ = مقفول. التاريخ حد أدنى وليس قرارًا: يضاف إليه تحقق المؤشرات.">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy("date");
            await save({ "monetization.earliestOpenDate": currentDate });
            setDate(null);
            setBusy(null);
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="earliest">التاريخ (يوم/شهر/سنة)</Label>
            <Input id="earliest" type="date" dir="ltr" value={currentDate} onChange={(e) => setDate(e.target.value)} className="w-48" />
          </div>
          <Button type="submit" disabled={busy === "date" || currentDate === (data.earliestOpenDate ?? "")}>
            {busy === "date" && <Loader2 className="animate-spin" aria-hidden="true" />}حفظ التاريخ
          </Button>
          {data.dateSet && (
            <Button type="button" variant="ghost" disabled={busy === "date"} onClick={async () => { setBusy("date"); await save({ "monetization.earliestOpenDate": "" }); setDate(null); setBusy(null); }}>
              إعادة القفل
            </Button>
          )}
        </form>
      </Section>

      <Section title="المؤشرات" description="آخر 30 يومًا من مؤشرات النمو (زمن أول عرض ونسبة الرد) و90 يومًا للتجار، وطوابير «تحتاج إجراء» الآن. العتبات فرضيات تُراجع بعد التجربة.">
        <div className="grid gap-3 md:grid-cols-2">
          {data.gates.map((g) => (
            <div key={g.id} className="rounded-lg border p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{g.labelAr}</p>
                  <p className="text-xs text-muted-foreground">{g.detailAr}</p>
                </div>
                <Badge variant={g.status === "PASS" ? "success" : g.status === "FAIL" ? "danger" : "neutral"}>{GATE_LABEL[g.status]}</Badge>
              </div>
              <p className={cn("mt-2 text-lg font-bold", GATE_TONE[g.status])}>{gateValue(g)}</p>
              <p className="text-xs text-muted-foreground">
                المطلوب: {gateTarget(g)}{g.status !== "NO_DATA" || g.sample > 0 ? ` · العينة ${n(g.sample)}` : ""}
                {g.id === "opsSla" && data.gateMetrics.opsOverdueKeys.length > 0 ? ` · المتأخر: ${data.gateMetrics.opsOverdueKeys.join("، ")}` : ""}
                {g.id === "dealCoverage" && data.gateMetrics.activeTraders > 0 ? ` · ${n(data.gateMetrics.tradersWithDeal)} من ${n(data.gateMetrics.activeTraders)} تاجر` : ""}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          صفقات العملاء المؤكدة اختيارية وقليلة الردود، فنسبة التجار أصحاب الصفقات رقم متحفظ. التفاصيل في{" "}
          <Link href="/dashboard/growth" className="text-primary hover:underline">مؤشرات النمو ← جودة تأكيد الصفقات</Link>.
        </p>
      </Section>

      <Section title="المفاتيح بالترتيب الموصى به" description="الأول: رسوم دخول المناقصة والظهور المميز (اختياريان ولا يخنقان العرض). ثم اشتراك مقدمي الخدمة، ثم حصة السوق، وأخيرًا ترتيب المشتركين أولًا.">
        <ol className="space-y-4">
          {byOrder.map((s) => {
            const gates = s.gates.map((id) => gateById.get(id)!).filter(Boolean);
            const opens = openValue(s);
            return (
              <li key={s.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{s.labelAr}</h3>
                      <Badge variant={s.step === 0 ? "danger" : "outline"}>{STEP_LABELS[s.step]}</Badge>
                      {s.isOn ? <Badge variant="warning">مفتوح الآن</Badge> : <Badge variant="neutral">مقفول</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">يدفعها: {s.whoPaysAr}</p>
                    <p className="text-sm">{s.noteAr}</p>
                    <code dir="ltr" className="text-xs text-muted-foreground">{s.key}{s.target ? ` = ${s.target}` : ""}</code>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {s.ready ? (
                      <Badge variant="success"><CheckCircle2 aria-hidden="true" />جاهز للفتح</Badge>
                    ) : (
                      <Badge variant="warning"><CircleAlert aria-hidden="true" />غير جاهز</Badge>
                    )}
                    {opens ? (
                      <Button size="sm" variant={s.isOn ? "outline" : s.ready ? "electric" : "secondary"} disabled={busy === s.id || (!s.isOn && !s.payable)} onClick={() => void toggle(s)}>
                        {busy === s.id && <Loader2 className="animate-spin" aria-hidden="true" />}
                        {s.isOn ? "إغلاق المفتاح" : s.ready ? "افتح" : "افتح بتأكيد مكتوب"}
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" asChild><Link href="/dashboard/settings?tab=tenders">حدّد الرسم من الإعدادات</Link></Button>
                    )}
                  </div>
                </div>
                {!s.payable && s.payableProblems.length > 0 && (
                  <p className="mt-3 flex items-start gap-2 rounded-md bg-destructive-soft p-3 text-sm text-destructive">
                    <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{s.payableProblems.join(" ")}</span>
                  </p>
                )}
                <ul className="mt-3 flex flex-wrap gap-2 text-xs">
                  {gates.map((g) => (
                    <li key={g.id} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-1", GATE_TONE[g.status])}>
                      {g.status === "PASS" ? <CheckCircle2 className="size-3" aria-hidden="true" /> : g.status === "FAIL" ? <CircleAlert className="size-3" aria-hidden="true" /> : <CircleDashed className="size-3" aria-hidden="true" />}
                      {g.labelAr}
                    </li>
                  ))}
                  <li className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-1", s.dateOk ? "text-success" : "text-muted-foreground")}>
                    {s.dateOk ? <LockOpen className="size-3" aria-hidden="true" /> : <Lock className="size-3" aria-hidden="true" />}
                    التاريخ
                  </li>
                </ul>
                {!s.ready && s.unmetAr.length > 0 && !s.isOn && (
                  <ul className="mt-2 list-disc ps-5 text-xs text-muted-foreground">
                    {s.unmetAr.map((u) => (<li key={u}>{u}</li>))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </Section>
    </div>
  );
}
