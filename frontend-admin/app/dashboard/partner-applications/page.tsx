"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { BadgeCheck, Handshake, Loader2, MessageCircle, Phone, PhoneCall, Save, UserPlus, XCircle, AlertTriangle } from "lucide-react";
import { CountrySelect, useCountries, useFlatCategories } from "@/components/market/pickers";
import { TRADER_WARNING } from "@/lib/market";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { apiErrorText } from "@/lib/i18n";
import {
  PARTNER_APPLICATION_STATUSES,
  PARTNER_KIND_LABELS,
  PARTNER_NOTES_MAX,
  PARTNER_STATUS_LABELS,
  createAccountHref,
  notesWithRejection,
  whatsAppHref,
  type PartnerApplication,
  type PartnerApplicationKind,
  type PartnerApplicationStatus,
  type UpdatePartnerApplicationInput,
} from "@/lib/partner-applications";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  InfoList,
  InfoRow,
  LoadingState,
  PageHeader,
  Pagination,
  StatusBadge,
  usePrompt,
} from "@/components/admin";

const ALL = "ALL";
const PAGE_SIZE = 20;

type StatusFilter = PartnerApplicationStatus | typeof ALL;
type KindFilter = PartnerApplicationKind | typeof ALL;

export default function PartnerApplicationsPage() {
  const [status, setStatus] = useState<StatusFilter>("NEW");
  const [kind, setKind] = useState<KindFilter>(ALL);
  const [countryCode, setCountryCode] = useState("");
  const countries = useCountries();
  const categories = useFlatCategories();
  const [page, setPage] = useState(1);
  /** Unsaved admin-notes edits, by application id. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);
  const { prompt, dialog } = usePrompt();

  const { data, error, loading, refreshing, reload } = useAsync(
    () =>
      apiClient.getPartnerApplications({
        status: status === ALL ? undefined : status,
        kind: kind === ALL ? undefined : kind,
        countryCode: countryCode || undefined,
        page,
        limit: PAGE_SIZE,
      }),
    [status, kind, countryCode, page],
  );

  // A failed reload keeps the rows on screen; say they may be stale.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const items = data?.items ?? [];
  const counts = data?.counts;
  const total = data?.total ?? 0;

  // Acting on the last row of a later page empties it — step back instead of
  // showing "no applications" while earlier pages still have some.
  useEffect(() => {
    if (!loading && data && data.items.length === 0 && page > 1) setPage((p) => p - 1);
  }, [loading, data, page]);
  const allCount = counts
    ? PARTNER_APPLICATION_STATUSES.reduce((sum, s) => sum + (counts[s] ?? 0), 0)
    : undefined;

  const update = async (app: PartnerApplication, body: UpdatePartnerApplicationInput, success: string) => {
    setActingId(app.id);
    try {
      await apiClient.updatePartnerApplication(app.id, body);
      toast.success(success);
      if (body.adminNotes !== undefined) {
        setDrafts((d) => {
          const next = { ...d };
          delete next[app.id];
          return next;
        });
      }
      await reload();
    } catch (e) {
      toast.error(`تعذّر تحديث الطلب: ${apiErrorText(e)}`);
    } finally {
      setActingId(null);
    }
  };

  const reject = async (app: PartnerApplication) => {
    const reason = await prompt({
      title: `رفض طلب ${app.companyName}`,
      description: "السبب اختياري، وهيتسجّل في ملاحظات الإدارة.",
      label: "سبب الرفض",
      multiline: true,
      required: false,
      confirmLabel: "رفض الطلب",
    });
    if (reason === null) return;
    await update(
      app,
      reason ? { status: "REJECTED", adminNotes: notesWithRejection(app.adminNotes, reason) } : { status: "REJECTED" },
      "تم رفض الطلب",
    );
  };

  /**
   * Creates the trader account straight from the application (phone sign-in, its country and categories).
   * The email is optional: when given (or already on the application) the account also gets that email and a
   * random temporary password, emailed to the applicant, so they can sign in to the trader portal even while
   * the WhatsApp/SMS code channel is down.
   */
  const approve = async (app: PartnerApplication) => {
    const countryName = countries.find((x) => x.code === (app.countryCode ?? "EG"))?.nameAr ?? app.countryCode ?? "مصر";
    const email = await prompt({
      title: `قبول ${app.companyName} وإنشاء حسابه؟`,
      description: `يُنشأ حساب تاجر في ${countryName} يدخل به المالك إلى تطبيق الأعمال برقم ${app.phone} (رمز التحقق)، بالأقسام والدول المذكورة في الطلب. إذا أدخلت بريدًا إلكترونيًا تُرسَل إليه كلمة مرور مؤقتة للدخول إلى بوابة التجار، وهو مفيد عندما تتعطل رموز التحقق. لتعديل البيانات قبل الإنشاء استخدم «إنشاء الحساب».`,
      label: "البريد الإلكتروني للدخول (اختياري)",
      placeholder: "name@company.com",
      defaultValue: app.email ?? "",
      dir: "ltr",
      inputMode: "email",
      required: false,
      confirmLabel: "قبول وإنشاء الحساب",
      validate: (v) => (!v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : "أدخل بريدًا إلكترونيًا صحيحًا"),
    });
    if (email === null) return;
    setActingId(app.id);
    try {
      const res = await apiClient.approvePartnerApplication(app.id, email ? { email } : {});
      toast.success(`تم إنشاء الحساب — الدخول برقم ${res.loginPhone ?? app.phone}`);
      if (res.loginEmail) {
        if (res.temporaryPasswordEmailed) toast.success(`أُرسلت كلمة مرور مؤقتة إلى ${res.loginEmail}`, { duration: 8000 });
        else toast.error(`تعذّر إرسال كلمة المرور المؤقتة إلى ${res.loginEmail}؛ يمكن للتاجر استخدام «نسيت كلمة المرور» في بوابة التجار.`, { duration: 10000 });
      }
      for (const w of res.warnings ?? []) toast(TRADER_WARNING[w] ?? w, { icon: <AlertTriangle aria-hidden className="size-4 shrink-0 text-warning" strokeWidth={1.75} />, duration: 8000 });
      await reload();
    } catch (e) {
      toast.error(`تعذّر إنشاء الحساب: ${apiErrorText(e)}`);
    } finally {
      setActingId(null);
    }
  };

  const changeFilter = (apply: () => void) => {
    apply();
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="طلبات الانضمام"
        description="موردون ومصانع كبائن تقدّموا للانضمام إلى المنصة. طلبات الموردين بأرقام موثّقة تُقبل تلقائيًا عند تفعيل ذلك في الإعدادات، ويبقى الحساب «غير موثّق» حتى تراجعه."
      />

      <FilterTabs
        className="mb-3"
        value={status}
        onChange={(v) => changeFilter(() => setStatus(v))}
        ariaLabel="تصفية الطلبات حسب الحالة"
        options={[
          ...PARTNER_APPLICATION_STATUSES.map((s) => ({
            value: s as StatusFilter,
            label: PARTNER_STATUS_LABELS[s],
            count: counts?.[s],
          })),
          { value: ALL, label: "الكل", count: allCount },
        ]}
      />

      <div className="mb-3 w-56">
        <CountrySelect value={countryCode} onChange={(v) => changeFilter(() => setCountryCode(v))} countries={countries} emptyLabel="كل الدول" />
      </div>

      <FilterTabs
        className="mb-4"
        variant="segmented"
        value={kind}
        onChange={(v) => changeFilter(() => setKind(v))}
        ariaLabel="تصفية الطلبات حسب النوع"
        options={[
          { value: ALL, label: "الكل" },
          { value: "SUPPLIER", label: "موردين" },
          { value: "CABIN_FACTORY", label: "مصانع كبائن" },
        ]}
      />

      {loading && !data ? (
        <LoadingState variant="list" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Handshake />}
          title="لا توجد طلبات انضمام"
          description={
            status === "NEW"
              ? "لا توجد طلبات جديدة حاليًا. عندما يقدّم مورّد أو مصنع طلبًا من الموقع سيظهر هنا."
              : "جرّب حالة أو نوعًا آخر."
          }
        />
      ) : (
        <div aria-busy={refreshing} className={cn("flex flex-col gap-4 transition-opacity", refreshing && "opacity-60")}>
          <ul className="flex flex-col gap-3">
            {items.map((app) => {
              const busy = actingId === app.id || refreshing;
              const draft = drafts[app.id] ?? app.adminNotes ?? "";
              const notesChanged = draft.trim() !== (app.adminNotes ?? "").trim();
              const wa = whatsAppHref(app.phone);
              const open = app.status === "NEW" || app.status === "CONTACTED";
              return (
                <li
                  key={app.id}
                  className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-foreground">{app.companyName}</p>
                        <Badge variant={app.kind === "CABIN_FACTORY" ? "info" : "primary"}>
                          {PARTNER_KIND_LABELS[app.kind] ?? app.kind}
                        </Badge>
                        <StatusBadge status={app.status} label={PARTNER_STATUS_LABELS[app.status]} />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        <bdi dir="ltr" className="font-mono">{app.reference}</bdi> · قدّم{" "}
                        <DateText value={app.createdAt} withTime />
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {app.status === "NEW" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void update(app, { status: "CONTACTED" }, "تم تسجيل التواصل")}
                        >
                          <PhoneCall aria-hidden="true" /> تم التواصل
                        </Button>
                      )}
                      {open && app.kind === "SUPPLIER" && (
                        <Button size="sm" variant="success" disabled={busy} onClick={() => void approve(app)}>
                          <BadgeCheck aria-hidden="true" /> قبول وإنشاء الحساب
                        </Button>
                      )}
                      {app.traderId && (
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/dashboard/traders/${app.traderId}`}>حساب التاجر</Link>
                        </Button>
                      )}
                      {open && (
                        <Button size="sm" variant="outline" asChild>
                          <Link href={createAccountHref(app)}>
                            <UserPlus aria-hidden="true" /> إنشاء الحساب
                          </Link>
                        </Button>
                      )}
                      {open && (
                        <Button size="sm" variant="destructive" disabled={busy} onClick={() => void reject(app)}>
                          <XCircle aria-hidden="true" /> رفض
                        </Button>
                      )}
                    </div>
                  </div>

                  <InfoList className="grid gap-x-8 md:grid-cols-2 md:divide-y-0">
                    <InfoRow label="اسم المسؤول" value={app.contactName} />
                    <InfoRow
                      label="الموبايل"
                      value={
                        <span className="flex flex-wrap items-center gap-3">
                          <a href={`tel:${app.phone}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                            <Phone className="size-3.5" aria-hidden="true" />
                            <bdi dir="ltr">{app.phone}</bdi>
                          </a>
                          {app.phoneVerifiedAt && <Badge variant="success">رقم موثّق</Badge>}
                          {wa && (
                            <a
                              href={wa}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-success hover:underline"
                              aria-label={`واتساب ${app.contactName}`}
                            >
                              <MessageCircle className="size-3.5" aria-hidden="true" /> واتساب
                            </a>
                          )}
                        </span>
                      }
                    />
                    <InfoRow label="البريد الإلكتروني" value={app.email} ltr />
                    <InfoRow
                      label="الدولة / المحافظة / المدينة"
                      value={[`${countries.find((x) => x.code === (app.countryCode ?? "EG"))?.nameAr ?? app.countryCode ?? ""}`, app.governorate, app.city].filter(Boolean).join(" — ")}
                    />
                    {!!app.categoryIds?.length && (
                      <InfoRow
                        label="الأقسام"
                        value={app.categoryIds.map((id) => { const cat = categories.find((x) => x.id === id); return cat ? cat.nameAr || cat.name : id; }).join("، ")}
                      />
                    )}
                    {!!app.servedCountries?.length && (
                      <InfoRow label="يصدّر إلى" value={app.servedCountries.join(" · ")} />
                    )}
                    <InfoRow label="السجل التجاري" value={app.commercialRecord} ltr copyable />
                    {app.reviewedAt && (
                      <InfoRow
                        label="آخر مراجعة"
                        value={
                          <span>
                            {app.reviewedBy?.name ?? "—"} · <DateText value={app.reviewedAt} withTime />
                          </span>
                        }
                      />
                    )}
                  </InfoList>

                  {app.specialties && (
                    <div className="text-sm">
                      <p className="font-medium text-muted-foreground">التخصص / ما الذي يبيعه</p>
                      <p className="whitespace-pre-line">{app.specialties}</p>
                    </div>
                  )}
                  {app.message && (
                    <div className="text-sm">
                      <p className="font-medium text-muted-foreground">رسالة المتقدّم</p>
                      <p className="whitespace-pre-line">{app.message}</p>
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5 rounded-md border border-border bg-surface p-3">
                    <Label htmlFor={`notes-${app.id}`}>ملاحظات الإدارة</Label>
                    <Textarea
                      id={`notes-${app.id}`}
                      className="min-h-[72px]"
                      maxLength={PARTNER_NOTES_MAX}
                      placeholder="مثلًا: تواصلت معه يوم كذا، وسيرسل السجل التجاري…"
                      value={draft}
                      onChange={(e) => setDrafts((d) => ({ ...d, [app.id]: e.target.value }))}
                    />
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!notesChanged || busy}
                        onClick={() => void update(app, { adminNotes: draft.trim() }, "تم حفظ الملاحظات")}
                      >
                        {actingId === app.id ? (
                          <Loader2 className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Save aria-hidden="true" />
                        )}
                        حفظ الملاحظات
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {total > PAGE_SIZE && (
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
          )}
        </div>
      )}

      {dialog}
    </div>
  );
}
