"use client";

import { useEffect, useMemo, useState } from "react";
import { Building, Loader2, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import type { AdminCompletedProject, CompletedProjectInput } from "@/lib/trust";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ButtonLoading } from "@/components/ui/loading";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  title: string;
  titleAr: string;
  governorate: string;
  buildingType: string;
  floors: string;
  elevatorsCount: string;
  description: string;
  images: string[];
  completedAt: string;
  isPublished: boolean;
  sortOrder: string;
}

const EMPTY: FormState = {
  title: "",
  titleAr: "",
  governorate: "",
  buildingType: "",
  floors: "",
  elevatorsCount: "",
  description: "",
  images: [],
  completedAt: "",
  isPublished: false,
  sortOrder: "0",
};

function toForm(p: AdminCompletedProject): FormState {
  return {
    title: p.title,
    titleAr: p.titleAr ?? "",
    governorate: p.governorate,
    buildingType: p.buildingType,
    floors: String(p.floors),
    elevatorsCount: p.elevatorsCount ? String(p.elevatorsCount) : "",
    description: p.description,
    images: p.images,
    completedAt: p.completedAt ? p.completedAt.slice(0, 10) : "",
    isPublished: p.isPublished,
    sortOrder: String(p.sortOrder),
  };
}

function toPayload(f: FormState): CompletedProjectInput {
  return {
    title: f.title.trim(),
    ...(f.titleAr.trim() ? { titleAr: f.titleAr.trim() } : {}),
    governorate: f.governorate.trim(),
    buildingType: f.buildingType.trim(),
    floors: Number(f.floors),
    ...(f.elevatorsCount ? { elevatorsCount: Number(f.elevatorsCount) } : {}),
    description: f.description.trim(),
    images: f.images,
    ...(f.completedAt ? { completedAt: f.completedAt } : {}),
    isPublished: f.isPublished,
    sortOrder: Number(f.sortOrder) || 0,
  };
}

/**
 * "مشاريع نفذناها" — the public projects gallery on the storefront
 * (/projects-gallery). The page and its footer link only appear once at
 * least one project is published. Never mention a supplier here.
 */
export default function CompletedProjectsPage() {
  const { confirm, confirmDialog } = useConfirm();
  const { data, error, loading, reload } = useAsync(() => apiClient.getCompletedProjects(), []);
  const projects = useMemo(() => (data ?? []) as AdminCompletedProject[], [data]);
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

  const refreshing = loading && !!data;
  const rowsDisabled = refreshing || busyId !== null;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY);
    setOpen(true);
  };

  const openEdit = (p: AdminCompletedProject) => {
    setEditingId(p.id);
    setForm(toForm(p));
    setOpen(true);
  };

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        const res = await apiClient.uploadImage(file);
        const url = typeof res === "string" ? res : res?.url;
        if (url) urls.push(url);
      }
      setForm((f) => ({ ...f, images: [...f.images, ...urls].slice(0, 20) }));
    } catch {
      toast.error("تعذّر رفع الصورة (الحد الأقصى 5 ميجابايت، JPG أو PNG أو WebP)");
    } finally {
      setUploading(false);
    }
  };

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (saving || uploading) return;
    if (!form.title.trim() || !form.governorate.trim() || !form.buildingType.trim() || !form.floors) {
      toast.error("أكمل العنوان والمحافظة ونوع المبنى وعدد الأدوار");
      return;
    }
    if (form.description.trim().length < 10) {
      toast.error("الوصف قصير جدًا");
      return;
    }
    if (form.isPublished && form.images.length === 0) {
      toast.error("لا يمكن نشر مشروع بدون صور");
      return;
    }
    setSaving(true);
    try {
      const payload = toPayload(form);
      if (editingId) await apiClient.updateCompletedProject(editingId, payload);
      else await apiClient.createCompletedProject(payload);
      toast.success("تم حفظ المشروع");
      setOpen(false);
      void reload();
    } catch (err) {
      toast.error(`تعذّر حفظ المشروع: ${apiErrorText(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (p: AdminCompletedProject) => {
    setBusyId(p.id);
    try {
      await apiClient.updateCompletedProject(p.id, { isPublished: !p.isPublished });
      void reload();
    } catch (err) {
      toast.error(`تعذّر تحديث المشروع: ${apiErrorText(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (p: AdminCompletedProject) => {
    const { confirmed } = await confirm({
      title: "حذف المشروع؟",
      description: `سيُحذف «${p.titleAr || p.title}» نهائيًا من معرض المشاريع. لن تتمكن من التراجع عن هذا الإجراء.`,
      confirmLabel: "حذف",
      tone: "destructive",
    });
    if (!confirmed) return;

    setBusyId(p.id);
    try {
      await apiClient.deleteCompletedProject(p.id);
      toast.success("تم حذف المشروع");
      void reload();
    } catch (err) {
      toast.error(`تعذّر حذف المشروع: ${apiErrorText(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  const newProjectButton = (label: string, variant: "electric" | "outline") => (
    <Button variant={variant} onClick={openNew}>
      <Plus aria-hidden="true" />
      {label}
    </Button>
  );

  const published = projects.filter((p) => p.isPublished).length;

  return (
    <div>
      <PageHeader
        title="مشاريع نفذناها"
        description="معرض المشاريع العام على الموقع. تظهر الصفحة ورابطها فقط عند نشر مشروع واحد على الأقل، وتُرتّب المشاريع تصاعديًا حسب رقم الترتيب. لا تذكر اسم أي مورد."
        meta={
          projects.length > 0 ? (
            <span className="text-sm text-muted-foreground">
              {formatNumber(published)} منشور من {formatNumber(projects.length)}
            </span>
          ) : null
        }
        actions={newProjectButton("مشروع جديد", "electric")}
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={projects}
            getRowKey={(p) => p.id}
            empty={
              <EmptyState
                icon={<Building />}
                title="لا توجد مشاريع بعد"
                description="أضف مشروعًا نفذته الشركة بصوره ليظهر في معرض المشاريع على الموقع."
                action={newProjectButton("إضافة أول مشروع", "outline")}
              />
            }
            columns={[
              {
                key: "project",
                header: "المشروع",
                mobile: "title",
                className: "max-w-[24rem]",
                cell: (p) => (
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted">
                      {p.images[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.images[0]} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <Building className="size-4 text-muted-foreground" aria-hidden="true" />
                      )}
                    </span>
                    <span className="truncate font-medium text-foreground" dir="auto">
                      {p.titleAr || p.title}
                    </span>
                  </span>
                ),
              },
              {
                key: "status",
                header: "الحالة",
                mobile: "badge",
                cell: (p) => <StatusBadge status={p.isPublished ? "PUBLISHED" : "DRAFT"} />,
              },
              {
                key: "details",
                header: "التفاصيل",
                cell: (p) => (
                  <span className="text-sm text-muted-foreground">
                    {p.governorate} · {p.buildingType} · {formatNumber(p.floors)} دور
                  </span>
                ),
              },
              {
                key: "images",
                header: "الصور",
                cell: (p) => <span className="numeric">{formatNumber(p.images.length)}</span>,
              },
              {
                key: "sortOrder",
                header: "الترتيب",
                cell: (p) => <span className="numeric">{formatNumber(p.sortOrder)}</span>,
              },
              {
                key: "publish",
                header: "النشر",
                cell: (p) => (
                  <Switch
                    checked={p.isPublished}
                    onCheckedChange={() => void togglePublish(p)}
                    disabled={rowsDisabled}
                    aria-label={`نشر «${p.titleAr || p.title}» على الموقع`}
                  />
                ),
              },
              {
                key: "actions",
                header: "الإجراءات",
                className: "text-end",
                cell: (p) => (
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => openEdit(p)}
                      disabled={rowsDisabled}
                      aria-label={`تعديل ${p.titleAr || p.title}`}
                      title="تعديل المشروع"
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => void remove(p)}
                      disabled={rowsDisabled}
                      aria-label={`حذف ${p.titleAr || p.title}`}
                      title="حذف المشروع"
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
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <form onSubmit={(e) => void save(e)} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editingId ? "تعديل مشروع" : "مشروع جديد"}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cp-titleAr">العنوان بالعربية</Label>
                <Input id="cp-titleAr" dir="rtl" value={form.titleAr} onChange={(e) => set("titleAr", e.target.value)} placeholder="برج سكني — مدينة نصر" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-title">العنوان (أساسي / إنجليزي) *</Label>
                <Input id="cp-title" dir="auto" value={form.title} onChange={(e) => set("title", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-gov">المحافظة *</Label>
                <Input id="cp-gov" value={form.governorate} onChange={(e) => set("governorate", e.target.value)} placeholder="القاهرة" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-type">نوع المبنى *</Label>
                <Input id="cp-type" value={form.buildingType} onChange={(e) => set("buildingType", e.target.value)} placeholder="سكني / إداري / مستشفى" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-floors">عدد الأدوار *</Label>
                <Input id="cp-floors" type="number" min={1} value={form.floors} onChange={(e) => set("floors", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-elev">عدد المصاعد</Label>
                <Input id="cp-elev" type="number" min={1} value={form.elevatorsCount} onChange={(e) => set("elevatorsCount", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-date">تاريخ التنفيذ</Label>
                <Input id="cp-date" type="date" value={form.completedAt} onChange={(e) => set("completedAt", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-sort">الترتيب (الأصغر يظهر أولًا)</Label>
                <Input id="cp-sort" type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cp-desc">الوصف بالعربية *</Label>
                <Textarea id="cp-desc" dir="rtl" rows={5} value={form.description} onChange={(e) => set("description", e.target.value)} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>الصور (أول صورة = الغلاف)</Label>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {form.images.map((src, i) => (
                    <div key={src + i} className="relative aspect-square overflow-hidden rounded-md border border-border bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" className="h-full w-full object-cover" />
                      <Button
                        type="button"
                        size="icon-sm"
                        className="absolute end-1 top-1 size-6 rounded-full bg-scrim/70 text-scrim-foreground shadow-none hover:bg-scrim/90 hover:shadow-none"
                        onClick={() => set("images", form.images.filter((_, j) => j !== i))}
                        aria-label={`حذف الصورة ${formatNumber(i + 1)}`}
                      >
                        <X className="size-3" aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                  <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border text-xs text-muted-foreground transition-colors hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
                    {uploading ? (
                      <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="size-5" aria-hidden="true" />
                    )}
                    {uploading ? "جارٍ الرفع..." : "رفع صور"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="sr-only"
                      disabled={uploading}
                      onChange={(e) => {
                        void onFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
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
