"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Loader2, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import type { AdminShowcaseClient, ShowcaseClientInput } from "@/lib/trust";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ButtonLoading } from "@/components/ui/loading";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

interface FormState {
  name: string;
  nameAr: string;
  logo: string;
  website: string;
  isPublished: boolean;
  sortOrder: string;
}

const EMPTY: FormState = { name: "", nameAr: "", logo: "", website: "", isPublished: true, sortOrder: "0" };

function toForm(c: AdminShowcaseClient): FormState {
  return {
    name: c.name,
    nameAr: c.nameAr ?? "",
    logo: c.logo,
    website: c.website ?? "",
    isPublished: c.isPublished,
    sortOrder: String(c.sortOrder),
  };
}

function toPayload(f: FormState): ShowcaseClientInput {
  return {
    name: f.name.trim(),
    nameAr: f.nameAr.trim(),
    logo: f.logo,
    website: f.website.trim(),
    isPublished: f.isPublished,
    sortOrder: Number(f.sortOrder) || 0,
  };
}

const label = (c: AdminShowcaseClient) => c.nameAr || c.name;

/**
 * "أهم عملائنا" — the client logo strip on the storefront home page. The
 * section only appears once at least one logo is published; logos are shown
 * in ascending order number.
 */
export default function ShowcaseClientsPage() {
  const { confirm, confirmDialog } = useConfirm();
  const { data, error, loading, refreshing, reload } = useAsync(() => apiClient.getShowcaseClients(), []);
  const clients = useMemo(() => (data ?? []) as AdminShowcaseClient[], [data]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // A failed reload (after a save, publish or delete) keeps the previous rows; say so.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const rowsDisabled = refreshing || busyId !== null;
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const openNew = () => {
    setEditingId(null);
    const next = clients.reduce((m, c) => Math.max(m, c.sortOrder), 0) + 1;
    setForm({ ...EMPTY, sortOrder: String(next) });
    setOpen(true);
  };

  const openEdit = (c: AdminShowcaseClient) => {
    setEditingId(c.id);
    setForm(toForm(c));
    setOpen(true);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await apiClient.uploadImage(file);
      const url = typeof res === "string" ? res : res?.url;
      if (url) set("logo", url);
    } catch {
      toast.error("تعذّر رفع اللوجو (الحد الأقصى 5 ميجابايت، PNG أو WebP أو JPG)");
    } finally {
      setUploading(false);
    }
  };

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (saving || uploading) return;
    if (form.name.trim().length < 2) {
      toast.error("اكتب اسم العميل");
      return;
    }
    if (!form.logo) {
      toast.error("ارفع لوجو العميل");
      return;
    }
    if (form.website.trim() && !/^https?:\/\//i.test(form.website.trim())) {
      toast.error("الموقع لازم يبدأ بـ https://");
      return;
    }
    setSaving(true);
    try {
      const payload = toPayload(form);
      if (editingId) await apiClient.updateShowcaseClient(editingId, payload);
      else await apiClient.createShowcaseClient(payload);
      toast.success("تم حفظ العميل");
      setOpen(false);
      void reload();
    } catch (err) {
      toast.error(`تعذّر حفظ العميل: ${apiErrorText(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (c: AdminShowcaseClient) => {
    setBusyId(c.id);
    try {
      await apiClient.updateShowcaseClient(c.id, { isPublished: !c.isPublished });
      void reload();
    } catch (err) {
      toast.error(`تعذّر تحديث العميل: ${apiErrorText(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (c: AdminShowcaseClient) => {
    const { confirmed } = await confirm({
      title: "حذف العميل؟",
      description: `سيُحذف «${label(c)}» نهائيًا من قسم «أهم عملائنا». لن تتمكن من التراجع عن هذا الإجراء.`,
      confirmLabel: "حذف",
      tone: "destructive",
    });
    if (!confirmed) return;
    setBusyId(c.id);
    try {
      await apiClient.deleteShowcaseClient(c.id);
      toast.success("تم حذف العميل");
      void reload();
    } catch (err) {
      toast.error(`تعذّر حذف العميل: ${apiErrorText(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  const newButton = (text: string, variant: "electric" | "outline") => (
    <Button variant={variant} onClick={openNew}>
      <Plus aria-hidden="true" />
      {text}
    </Button>
  );

  const published = clients.filter((c) => c.isPublished).length;

  return (
    <div>
      <PageHeader
        title="أهم عملائنا"
        description="لوجوهات العملاء اللي بتظهر في الصفحة الرئيسية للموقع. القسم يظهر لما يكون فيه عميل واحد منشور على الأقل، والترتيب تصاعدي حسب رقم الترتيب. يفضّل لوجو بخلفية شفافة (PNG أو WebP)."
        meta={
          clients.length > 0 ? (
            <span className="text-sm text-muted-foreground">
              {formatNumber(published)} منشور من {formatNumber(clients.length)}
            </span>
          ) : null
        }
        actions={newButton("عميل جديد", "electric")}
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={clients}
            getRowKey={(c) => c.id}
            empty={
              <EmptyState
                icon={<BadgeCheck />}
                title="لا يوجد عملاء بعد"
                description="أضف لوجو عميل اشتغلت معاه الشركة ليظهر في قسم «أهم عملائنا» على الموقع."
                action={newButton("إضافة أول عميل", "outline")}
              />
            }
            columns={[
              {
                key: "client",
                header: "العميل",
                mobile: "title",
                className: "max-w-[24rem]",
                cell: (c) => (
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-scrim-foreground p-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.logo} alt="" className="max-h-full max-w-full object-contain" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-foreground" dir="auto">
                        {label(c)}
                      </span>
                      {c.nameAr && (
                        <span className="block truncate text-xs text-muted-foreground" dir="ltr">
                          {c.name}
                        </span>
                      )}
                    </span>
                  </span>
                ),
              },
              {
                key: "status",
                header: "الحالة",
                mobile: "badge",
                cell: (c) => <StatusBadge status={c.isPublished ? "PUBLISHED" : "DRAFT"} />,
              },
              {
                key: "website",
                header: "الموقع",
                cell: (c) =>
                  c.website ? (
                    <a href={c.website} target="_blank" rel="noopener noreferrer" dir="ltr" className="text-sm text-primary hover:underline">
                      {c.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                    </a>
                  ) : (
                    <span className="text-sm text-muted-foreground">—</span>
                  ),
              },
              {
                key: "sortOrder",
                header: "الترتيب",
                cell: (c) => <span className="numeric">{formatNumber(c.sortOrder)}</span>,
              },
              {
                key: "publish",
                header: "النشر",
                cell: (c) => (
                  <Switch
                    checked={c.isPublished}
                    onCheckedChange={() => void togglePublish(c)}
                    disabled={rowsDisabled}
                    aria-label={`نشر «${label(c)}» على الموقع`}
                  />
                ),
              },
              {
                key: "actions",
                header: "الإجراءات",
                className: "text-end",
                cell: (c) => (
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => openEdit(c)}
                      disabled={rowsDisabled}
                      aria-label={`تعديل ${label(c)}`}
                      title="تعديل العميل"
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => void remove(c)}
                      disabled={rowsDisabled}
                      aria-label={`حذف ${label(c)}`}
                      title="حذف العميل"
                    >
                      <Trash2 className="text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      <Dialog open={open} onOpenChange={(o) => !saving && setOpen(o)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <form onSubmit={(e) => void save(e)} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editingId ? "تعديل عميل" : "عميل جديد"}</DialogTitle>
            </DialogHeader>

            <div className="space-y-2">
              <Label>اللوجو *</Label>
              <div className="flex items-center gap-4">
                <div className="relative flex h-28 w-40 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-scrim-foreground p-3">
                  {form.logo ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={form.logo} alt="" className="max-h-full max-w-full object-contain" />
                      <Button
                        type="button"
                        size="icon-sm"
                        className="absolute end-1 top-1 size-6 rounded-full bg-scrim/70 text-scrim-foreground shadow-none hover:bg-scrim/90 hover:shadow-none"
                        onClick={() => set("logo", "")}
                        aria-label="إزالة اللوجو"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </Button>
                    </>
                  ) : (
                    <BadgeCheck className="size-8 text-muted-foreground/40" aria-hidden="true" />
                  )}
                </div>
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border px-4 py-3 text-sm text-muted-foreground transition-colors hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
                  {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Upload className="size-4" aria-hidden="true" />}
                  {uploading ? "جارٍ الرفع..." : form.logo ? "تغيير اللوجو" : "رفع لوجو"}
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      void onFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sc-nameAr">الاسم بالعربية</Label>
                <Input id="sc-nameAr" dir="rtl" value={form.nameAr} onChange={(e) => set("nameAr", e.target.value)} placeholder="وزارة الداخلية" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-name">الاسم (أساسي / إنجليزي) *</Label>
                <Input id="sc-name" dir="auto" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Ministry of Interior" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-web">موقع العميل (اختياري)</Label>
                <Input id="sc-web" dir="ltr" type="url" value={form.website} onChange={(e) => set("website", e.target.value)} placeholder="https://" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-sort">الترتيب (الأصغر يظهر أولًا)</Label>
                <Input id="sc-sort" type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
              </div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Switch checked={form.isPublished} onCheckedChange={(v) => set("isPublished", v)} />
                منشور على الموقع
              </label>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                إلغاء
              </Button>
              <Button type="submit" disabled={saving || uploading}>
                {saving ? <ButtonLoading /> : null}
                {saving ? "جارٍ الحفظ..." : "حفظ"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {confirmDialog}
    </div>
  );
}
