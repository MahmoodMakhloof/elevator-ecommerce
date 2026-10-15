"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Handshake, Loader2, MessageCircle, Phone, PhoneCall, Save, UserPlus, XCircle } from "lucide-react";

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
        page,
        limit: PAGE_SIZE,
      }),
    [status, kind, page],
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

  const changeFilter = (apply: () => void) => {
    apply();
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="طلبات الانضمام"
        description="موردين ومصانع كبائن قدّموا من الموقع وعايزين ينضموا للمنصة"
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
              ? "مفيش طلبات جديدة دلوقتي. أول ما مورد أو مصنع يقدّم من الموقع هيظهر هنا."
              : "جرّب حالة أو نوع تاني."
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
                      {open && (
                        <Button size="sm" variant="success" asChild>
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
                      label="المحافظة / المدينة"
                      value={[app.governorate, app.city].filter(Boolean).join(" — ")}
                    />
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
                      <p className="font-medium text-muted-foreground">التخصص / بيبيع إيه</p>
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
                      placeholder="مثلًا: كلمته يوم كذا، هيبعت السجل التجاري…"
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
