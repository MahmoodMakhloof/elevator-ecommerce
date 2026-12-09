"use client";

/**
 * «الطلب اللي ما اتلبّاش» + «مهمة: دوّر على مورّد» (concierge item 4).
 * Top: requests that closed/expired with no offers, or one offer the customer neither contacted nor bought,
 * grouped by category + governorate + part. Bottom: the find-a-supplier tasks. A trader added from a task
 * receives the newest open requests of that group (capped by market.supplierTaskBackfillMax).
 */
import Link from "next/link";
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { PageHeader, Section, LoadingState, ErrorState, DateText, ResponsiveTable, StatusBadge, FilterTabs, usePrompt } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { SUPPLIER_TASK_STATUS_AR, marketCompleteAdmin, type SupplierTaskRow, type UnmetGroup } from "@/lib/market-complete";

const groupName = (g: { category: { name: string; nameAr: string | null } | null; region: { nameAr: string | null; nameEn: string | null } | null; partKey: string }) =>
  [g.category?.nameAr ?? g.category?.name ?? "بدون قسم", g.region?.nameAr ?? g.region?.nameEn ?? "كل المحافظات", g.partKey || null].filter(Boolean).join(" · ");

export default function SupplierTasksPage() {
  const countries = useCountries();
  const [country, setCountry] = useState("");
  const [tab, setTab] = useState<"tasks" | "unmet">("tasks");
  return (
    <div className="space-y-6">
      <PageHeader title="الطلب اللي ما اتلبّاش" description="طلبات انتهت بلا عروض أو بعرض واحد ما اتواصل معاه العميل ولا اشتراه. افتح مهمة وادوّر على مورّد، ولما تضيفه من المهمة يوصله أحدث الطلبات المفتوحة في نفس القسم والمحافظة." />
      <div className="flex flex-wrap items-center gap-3">
        <FilterTabs value={tab} onChange={setTab} options={[{ value: "tasks", label: "المهام" }, { value: "unmet", label: "الطلبات غير الملبّاة" }]} />
        <div className="w-48">
          <CountrySelect value={country} onChange={setCountry} countries={countries} emptyLabel="كل الدول" />
        </div>
      </div>
      {tab === "tasks" ? <TasksSection country={country} /> : <UnmetSection country={country} onOpened={() => setTab("tasks")} />}
    </div>
  );
}

function UnmetSection({ country, onOpened }: { country: string; onOpened: () => void }) {
  const unmet = useAsync(() => marketCompleteAdmin.unmet(country || undefined), [country]);
  const [busy, setBusy] = useState<string | null>(null);
  const open = async (g: UnmetGroup) => {
    setBusy(g.key);
    try {
      await marketCompleteAdmin.createSupplierTask({ countryCode: g.countryCode, categoryId: g.categoryId, regionId: g.regionId, partKey: g.partKey });
      toast.success("اتفتحت المهمة");
      onOpened();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Section title={unmet.data ? `آخر ${unmet.data.windowDays} يوم` : "الطلبات غير الملبّاة"}>
      {unmet.error ? <ErrorState description={apiErrorText(unmet.error)} onRetry={unmet.reload} /> : !unmet.data ? <LoadingState variant="list" count={4} /> : unmet.data.groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">مفيش طلبات ما اتلبّتش في الفترة دي.</p>
      ) : (
        <ResponsiveTable
          data={unmet.data.groups}
          getRowKey={(g) => g.key}
          columns={[
            { key: "g", header: "المجموعة", mobile: "title", cell: (g) => `${g.countryCode} · ${groupName(g)}` },
            { key: "n", header: "عدد الطلبات", mobile: "subtitle", cell: (g) => `${g.count} (بلا عروض ${g.noOffers} · بعرض واحد ${g.oneOffer})` },
            { key: "l", header: "آخر طلب", cell: (g) => <span>{g.label} · <DateText value={g.latestAt} /></span> },
            {
              key: "a",
              header: "",
              mobile: "badge",
              cell: (g) => g.task ? <StatusBadge status={g.task.status} label={SUPPLIER_TASK_STATUS_AR[g.task.status]} /> : (
                <Button size="sm" disabled={busy === g.key} onClick={() => open(g)}>مهمة: دوّر على مورّد</Button>
              ),
            },
          ]}
        />
      )}
      {unmet.data?.truncated && <p className="mt-2 text-xs text-muted-foreground">القائمة اتقصّت عند الحد الأقصى؛ ضيّق على دولة.</p>}
    </Section>
  );
}

function TasksSection({ country }: { country: string }) {
  const tasks = useAsync(() => marketCompleteAdmin.supplierTasks(), []);
  const { prompt, dialog } = usePrompt();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(id);
    try {
      await fn();
      toast.success(ok);
      tasks.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };
  const rows = (tasks.data ?? []).filter((t) => !country || t.countryCode === country);
  const addTraderHref = (t: SupplierTaskRow) => {
    const q = new URLSearchParams({ taskId: t.id, countryCode: t.countryCode });
    if (t.categoryId) q.set("categoryId", t.categoryId);
    return `/dashboard/traders/new?${q.toString()}`;
  };
  return (
    <Section title="مهام «دوّر على مورّد»">
      {tasks.error ? <ErrorState description={apiErrorText(tasks.error)} onRetry={tasks.reload} /> : !tasks.data ? <LoadingState variant="list" count={4} /> : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">مفيش مهام. افتح واحدة من «الطلبات غير الملبّاة».</p>
      ) : (
        <ResponsiveTable
          data={rows}
          getRowKey={(t) => t.id}
          columns={[
            { key: "g", header: "المجموعة", mobile: "title", cell: (t) => `${t.countryCode} · ${groupName(t)}` },
            { key: "s", header: "الحالة", mobile: "badge", cell: (t) => <StatusBadge status={t.status} label={SUPPLIER_TASK_STATUS_AR[t.status]} /> },
            { key: "o", header: "طلبات مفتوحة الآن", cell: (t) => t.openRequests },
            { key: "t", header: "المورّد", mobile: "subtitle", cell: (t) => t.trader ? <Link className="underline" href={`/dashboard/traders/${t.trader.id}`}>{t.trader.companyName}</Link> : "—" },
            { key: "n", header: "ملاحظة", cell: (t) => t.note ?? "—" },
            {
              key: "a",
              header: "",
              cell: (t) => t.status === "TRADER_ADDED" ? null : (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" asChild><Link href={addTraderHref(t)}>ضيف مورّد</Link></Button>
                  {t.status === "OPEN" && <Button size="sm" variant="outline" disabled={busy === t.id} onClick={() => run(t.id, () => marketCompleteAdmin.updateSupplierTask(t.id, { status: "IN_PROGRESS" }), "اتحدّثت")}>بدأت</Button>}
                  <Button size="sm" variant="outline" disabled={busy === t.id} onClick={async () => {
                    const note = await prompt({ title: "مفيش مورّد", label: "ملاحظة (اختياري)", required: false });
                    if (note === null) return;
                    run(t.id, () => marketCompleteAdmin.updateSupplierTask(t.id, { status: t.status === "NONE" ? "OPEN" : "NONE", note: note || undefined }), "اتحدّثت");
                  }}>{t.status === "NONE" ? "أعد الفتح" : "مفيش مورّد"}</Button>
                </div>
              ),
            },
          ]}
        />
      )}
      {dialog}
    </Section>
  );
}
