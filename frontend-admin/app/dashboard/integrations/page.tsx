"use client";

import { useEffect, useState } from "react";
import { Copy, KeyRound, Plug, ShieldX } from "lucide-react";
import { toast } from "react-hot-toast";

import { IntegrationClientRow, IntegrationDelivery, apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { useAsync } from "@/lib/use-async";
import { seoAdmin } from "@/lib/seo-admin";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
  Pagination,
  ResponsiveTable,
  Section,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

const TITLE = "الربط مع الأنظمة (ERP)";
const DESCRIPTION = "مفاتيح الـ API، وروابط الـ Webhook، ومتابعة الأحداث المُرسلة وفشلها. للمدير العام فقط.";

const SCOPE_LABELS: Record<string, string> = {
  "catalog.match": "مطابقة القطع بالكتالوج",
  "rfq.draft": "إنشاء مسودة طلب تسعير",
  "rfq.read": "قراءة حالة طلب التسعير",
  "link.manage": "ربط حسابات العملاء",
};

const EVENT_LABELS: Record<string, string> = {
  "rfq.published": "نشر طلب تسعير",
  "rfq.offer_received": "وصول عرض سعر",
  "rfq.closed": "إغلاق طلب تسعير",
  "deal.confirmed": "تأكيد صفقة",
};

const DELIVERY_TONES = { PENDING: "info", DELIVERED: "success", DEAD: "danger" } as const;
const DELIVERY_LABELS = { PENDING: "في الانتظار", DELIVERED: "تم التسليم", DEAD: "فشل نهائي" } as const;

type Secrets = { title: string; items: Array<{ label: string; value: string }> } | null;

export default function IntegrationsPage() {
  const { isSuperAdmin } = useAuthStore();
  if (!isSuperAdmin()) {
    return (
      <div>
        <PageHeader title={TITLE} />
        <div className="flex max-w-2xl items-start gap-3 rounded-md border border-destructive/40 bg-destructive-soft p-6">
          <ShieldX className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
          <p className="font-semibold text-foreground">هذه الصفحة مخصّصة للمدير العام فقط.</p>
        </div>
      </div>
    );
  }
  return <IntegrationsBody />;
}

function IntegrationsBody() {
  const [tab, setTab] = useState<"clients" | "deliveries">("clients");
  return (
    <div>
      <PageHeader title={TITLE} description={DESCRIPTION} />
      <TelegramCard />
      <div className="mb-4">
        <FilterTabs
          value={tab}
          onChange={(v) => setTab(v as "clients" | "deliveries")}
          ariaLabel="أقسام الربط"
          options={[
            { value: "clients", label: "العملاء والمفاتيح" },
            { value: "deliveries", label: "الأحداث المُرسلة" },
          ]}
        />
      </div>
      {tab === "clients" ? <ClientsPanel /> : <DeliveriesPanel />}
    </div>
  );
}

function ClientsPanel() {
  const { data, error, loading, reload } = useAsync(() => apiClient.listIntegrationClients(), []);
  const meta = useAsync(() => apiClient.getIntegrationMeta(), []);
  const [createOpen, setCreateOpen] = useState(false);
  const [secrets, setSecrets] = useState<Secrets>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  const act = async (c: IntegrationClientRow, run: () => Promise<void>, failure: string) => {
    setBusyId(c.id);
    try {
      await run();
      reload();
    } catch (e) {
      toast.error(`${failure}: ${apiErrorText(e)}`);
    } finally {
      setBusyId(null);
    }
  };

  const rotateKey = async (c: IntegrationClientRow) => {
    const { confirmed } = await confirm({
      title: "تغيير مفتاح الـ API؟",
      description: `المفتاح الحالي لـ «${c.name}» سيتوقف فورًا. سيظهر المفتاح الجديد مرة واحدة فقط.`,
      confirmLabel: "تغيير المفتاح",
      tone: "destructive",
    });
    if (!confirmed) return;
    await act(c, async () => {
      const r = await apiClient.rotateIntegrationKey(c.id);
      setSecrets({ title: `المفتاح الجديد لـ «${c.name}»`, items: [{ label: "API Key", value: r.apiKey }] });
    }, "تعذّر تغيير المفتاح");
  };

  const rotateSecret = async (c: IntegrationClientRow) => {
    const { confirmed } = await confirm({
      title: "تغيير سر توقيع الـ Webhook؟",
      description: "لازم تحدّث السر في الطرف المستقبِل، وإلا هيرفض الأحداث الجديدة.",
      confirmLabel: "تغيير السر",
      tone: "destructive",
    });
    if (!confirmed) return;
    await act(c, async () => {
      const r = await apiClient.rotateIntegrationWebhookSecret(c.id);
      setSecrets({ title: `سر التوقيع الجديد لـ «${c.name}»`, items: [{ label: "Webhook Secret", value: r.webhookSecret }] });
    }, "تعذّر تغيير السر");
  };

  const toggle = async (c: IntegrationClientRow) => {
    if (c.isActive) {
      const { confirmed } = await confirm({
        title: "إيقاف هذا العميل؟",
        description: `طلبات «${c.name}» هتترفض فورًا ولن تُرسل له أحداث.`,
        confirmLabel: "إيقاف",
        tone: "destructive",
      });
      if (!confirmed) return;
    }
    await act(c, async () => {
      await apiClient.updateIntegrationClient(c.id, { isActive: !c.isActive });
      toast.success(c.isActive ? "تم إيقاف العميل" : "تم تفعيل العميل");
    }, "تعذّر تحديث العميل");
  };

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button variant="electric" onClick={() => setCreateOpen(true)}>
          <Plug className="size-4" aria-hidden="true" /> عميل ربط جديد
        </Button>
      </div>
      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <ResponsiveTable
          data={data ?? []}
          getRowKey={(c) => c.id}
          empty={<EmptyState icon={<Plug />} title="لا يوجد عملاء ربط" description="أنشئ عميلًا لكل نظام ERP تريد ربطه بالسوق." />}
          columns={[
            { key: "name", header: "الاسم", cell: (c) => <span className="font-semibold">{c.name}</span>, mobile: "title" },
            { key: "state", header: "الحالة", cell: (c) => <StatusBadge status={c.isActive ? "ACTIVE" : "DISABLED"} label={c.isActive ? "نشط" : "موقوف"} tone={c.isActive ? "success" : "neutral"} />, mobile: "badge" },
            { key: "key", header: "المفتاح", cell: (c) => <code dir="ltr" className="text-xs">{c.keyPrefix}…</code> },
            { key: "scopes", header: "الصلاحيات", cell: (c) => c.scopes.map((s) => SCOPE_LABELS[s] ?? s).join("، "), mobile: "hidden" },
            { key: "hook", header: "Webhook", cell: (c) => (c.webhookUrl ? <span dir="ltr" className="text-xs">{c.webhookUrl}</span> : "—"), mobile: "hidden" },
            { key: "queue", header: "أحداث", cell: (c) => `${formatNumber(c.pendingEvents ?? 0)} معلّق / ${formatNumber(c.deadEvents ?? 0)} فاشل`, mobile: "field" },
            { key: "links", header: "حسابات مربوطة", cell: (c) => formatNumber(c.activeLinks ?? 0), mobile: "field" },
            { key: "used", header: "آخر استخدام", cell: (c) => <DateText value={c.lastUsedAt} withTime relative fallback="لم يُستخدم" />, mobile: "field" },
            {
              key: "actions",
              header: "",
              cell: (c) => (
                <div className="flex flex-wrap justify-end gap-2">
                  <Button size="sm" variant="outline" disabled={busyId === c.id} onClick={() => rotateKey(c)}>
                    <KeyRound className="size-3.5" aria-hidden="true" /> مفتاح جديد
                  </Button>
                  <Button size="sm" variant="outline" disabled={busyId === c.id} onClick={() => rotateSecret(c)}>سر جديد</Button>
                  <Button size="sm" variant="outline" disabled={busyId === c.id} onClick={() => toggle(c)}>{c.isActive ? "إيقاف" : "تفعيل"}</Button>
                </div>
              ),
              mobile: "field",
            },
          ]}
        />
      )}
      {createOpen && (
        <CreateClientDialog
          scopes={meta.data?.scopes ?? Object.keys(SCOPE_LABELS)}
          onClose={() => setCreateOpen(false)}
          onCreated={(r) => {
            setCreateOpen(false);
            setSecrets({
              title: `تم إنشاء «${r.client.name}»`,
              items: [
                { label: "API Key", value: r.apiKey },
                { label: "Webhook Secret", value: r.webhookSecret },
              ],
            });
            reload();
          }}
        />
      )}
      <SecretsDialog secrets={secrets} onClose={() => setSecrets(null)} />
      {confirmDialog}
    </div>
  );
}

function CreateClientDialog({ scopes, onClose, onCreated }: {
  scopes: string[];
  onClose: () => void;
  onCreated: (r: { client: IntegrationClientRow; apiKey: string; webhookSecret: string }) => void;
}) {
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (saving) return;
    if (name.trim().length < 2) return toast.error("اسم العميل مطلوب");
    if (!picked.length) return toast.error("اختر صلاحية واحدة على الأقل");
    setSaving(true);
    try {
      onCreated(await apiClient.createIntegrationClient({ name: name.trim(), scopes: picked, webhookUrl: webhookUrl.trim() || undefined }));
    } catch (e) {
      toast.error(`تعذّر الإنشاء: ${apiErrorText(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>عميل ربط جديد</DialogTitle>
          <DialogDescription>أعطِ كل نظام أقل صلاحيات يحتاجها. المفتاح بيظهر مرة واحدة بعد الإنشاء.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ic-name">الاسم</Label>
            <Input id="ic-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Montra ERP — شركة الأمل" />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">الصلاحيات</legend>
            {scopes.map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={picked.includes(s)}
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...p, s] : p.filter((x) => x !== s)))}
                />
                <span>{SCOPE_LABELS[s] ?? s}</span>
                <code dir="ltr" className="text-xs text-muted-foreground">{s}</code>
              </label>
            ))}
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor="ic-hook">رابط Webhook (اختياري)</Label>
            <Input id="ic-hook" dir="ltr" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} placeholder="https://erp.example.com/hooks/montra" />
            <p className="text-xs text-muted-foreground">لازم يكون https. الأحداث: {Object.values(EVENT_LABELS).join("، ")}.</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>إلغاء</Button>
          <Button variant="electric" onClick={submit} disabled={saving}>إنشاء</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SecretsDialog({ secrets, onClose }: { secrets: Secrets; onClose: () => void }) {
  const copy = async (v: string) => {
    try {
      await navigator.clipboard.writeText(v);
      toast.success("تم النسخ");
    } catch {
      toast.error("تعذّر النسخ، انسخه يدويًا");
    }
  };
  return (
    <Dialog open={!!secrets} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{secrets?.title}</DialogTitle>
          <DialogDescription>انسخ القيم دلوقتي وخزّنها في مكان آمن. مش هتظهر تاني، ولو ضاعت اعمل مفتاح جديد.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {secrets?.items.map((i) => (
            <div key={i.label} className="space-y-1">
              <Label>{i.label}</Label>
              <div className="flex items-center gap-2">
                <code dir="ltr" className="flex-1 break-all rounded-md border border-border bg-surface p-2 text-xs">{i.value}</code>
                <Button size="sm" variant="outline" onClick={() => copy(i.value)} aria-label={`نسخ ${i.label}`}>
                  <Copy className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button onClick={onClose}>تم، حفظتها</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const PAGE_SIZE = 30;

function DeliveriesPanel() {
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const { data, error, loading, refreshing, reload } = useAsync(
    () => apiClient.getIntegrationDeliveries({ status: status === "ALL" ? undefined : status, page, limit: PAGE_SIZE }),
    [status, page],
  );
  const [retrying, setRetrying] = useState<string | null>(null);

  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const retry = async (d: IntegrationDelivery) => {
    setRetrying(d.id);
    try {
      await apiClient.retryIntegrationDelivery(d.id);
      toast.success("أُعيد الحدث للطابور");
      reload();
    } catch (e) {
      toast.error(`تعذّرت إعادة المحاولة: ${apiErrorText(e)}`);
    } finally {
      setRetrying(null);
    }
  };

  const counts = data?.counts ?? {};
  return (
    <Section title="الأحداث المُرسلة" description="كل حدث بيتوقّع بتوقيع HMAC ويُعاد إرساله تلقائيًا بتباعد زمني، وبعد المحاولات كلها يتحوّل لـ«فشل نهائي» وتقدر تعيده من هنا.">
      <div className="mb-4">
        <FilterTabs
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          ariaLabel="تصفية الأحداث"
          options={[
            { value: "ALL", label: "الكل" },
            { value: "DEAD", label: "فشل نهائي", count: counts.DEAD ?? 0 },
            { value: "PENDING", label: "في الانتظار", count: counts.PENDING ?? 0 },
            { value: "DELIVERED", label: "تم التسليم", count: counts.DELIVERED ?? 0 },
          ]}
        />
      </div>
      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={data?.items ?? []}
            getRowKey={(d) => d.id}
            empty={<EmptyState icon={<Plug />} title="لا توجد أحداث" description="هتظهر هنا الأحداث اللي بتتبعت للأنظمة المربوطة." />}
            columns={[
              { key: "type", header: "الحدث", cell: (d) => EVENT_LABELS[d.eventType] ?? d.eventType, mobile: "title" },
              { key: "status", header: "الحالة", cell: (d) => <StatusBadge status={d.status} label={DELIVERY_LABELS[d.status]} tone={DELIVERY_TONES[d.status]} />, mobile: "badge" },
              { key: "client", header: "العميل", cell: (d) => d.clientName },
              { key: "attempts", header: "المحاولات", cell: (d) => formatNumber(d.attempts) },
              { key: "error", header: "آخر خطأ", cell: (d) => (d.lastError ? <span dir="ltr" className="text-xs">{d.lastError}</span> : "—"), mobile: "hidden" },
              { key: "next", header: "المحاولة القادمة", cell: (d) => (d.status === "PENDING" ? <DateText value={d.nextAttemptAt} withTime /> : "—"), mobile: "hidden" },
              { key: "at", header: "أُنشئ", cell: (d) => <DateText value={d.createdAt} withTime /> },
              {
                key: "actions",
                header: "",
                cell: (d) => (d.status === "DELIVERED" ? null : (
                  <Button size="sm" variant="outline" disabled={retrying === d.id} onClick={() => retry(d)}>إعادة المحاولة</Button>
                )),
                mobile: "field",
              },
            ]}
          />
          <Pagination className="mt-4" page={page} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPageChange={setPage} />
        </div>
      )}
    </Section>
  );
}

/**
 * Owner alerts on Telegram (backend/src/owner-alerts): every admin notice and the main business
 * events reach the owner once a minute. Needs TELEGRAM_BOT_TOKEN (Secret) + TELEGRAM_OWNER_CHAT_ID
 * (Variable) in GitHub; this button sends one test message.
 */
function TelegramCard() {
  const [busy, setBusy] = useState(false);
  async function test() {
    setBusy(true);
    try {
      const r = await seoAdmin.telegramTest();
      if (r.ok) toast.success("اتبعتت رسالة تجربة على تليجرام");
      else toast.error("تليجرام لسه مش متربط: ضيف TELEGRAM_BOT_TOKEN وTELEGRAM_OWNER_CHAT_ID في GitHub واعمل نشر");
    } catch {
      toast.error("مقدرناش نبعت الرسالة");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded border bg-muted/30 p-3 text-sm">
      <span>إشعارات صاحب البيزنس على تليجرام: أي تنبيه للإدارة، وتسجيلات وطلبات ومناقصات وتذاكر جديدة، كل دقيقة.</span>
      <Button variant="outline" size="sm" onClick={test} disabled={busy}>
        جرّب إشعار تليجرام
      </Button>
    </div>
  );
}
