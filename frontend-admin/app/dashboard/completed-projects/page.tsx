"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Edit, Trash2, Upload, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { apiClient } from "@/lib/api/client";
import type { AdminCompletedProject, CompletedProjectInput } from "@/lib/trust";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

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
  const [projects, setProjects] = useState<AdminCompletedProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setProjects(await apiClient.getCompletedProjects());
    } catch {
      toast.error("تعذر تحميل المشاريع");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
      toast.error("تعذر رفع الصورة (الحد الأقصى 5 ميجا، JPG/PNG/WEBP)");
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!form.title.trim() || !form.governorate.trim() || !form.buildingType.trim() || !form.floors) {
      toast.error("اكمل العنوان والمحافظة ونوع المبنى وعدد الأدوار");
      return;
    }
    if (form.description.trim().length < 10) {
      toast.error("الوصف قصير جداً");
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
      toast.success("تم الحفظ");
      setOpen(false);
      load();
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message;
      toast.error(msg || "تعذر حفظ المشروع");
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (p: AdminCompletedProject) => {
    try {
      await apiClient.updateCompletedProject(p.id, { isPublished: !p.isPublished });
      load();
    } catch (err: unknown) {
      toast.error((err as { message?: string })?.message || "تعذر التحديث");
    }
  };

  const remove = async (p: AdminCompletedProject) => {
    if (!confirm(`حذف «${p.titleAr || p.title}» نهائياً؟`)) return;
    try {
      await apiClient.deleteCompletedProject(p.id);
      toast.success("تم الحذف");
      load();
    } catch {
      toast.error("تعذر الحذف");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">مشاريع نفذناها</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            معرض المشاريع العام على الموقع. الصفحة ورابطها بيظهروا بس لما يكون فيه مشروع منشور واحد على الأقل.
            الترتيب تصاعدي حسب رقم الترتيب. ماتذكرش اسم أي مورد.
          </p>
        </div>
        <Button onClick={openNew}>
          <Plus className="h-4 w-4" />
          مشروع جديد
        </Button>
      </div>

      {loading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : projects.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">لا توجد مشاريع بعد</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <Card key={p.id} className="overflow-hidden">
              <div className="aspect-[4/3] bg-muted">
                {p.images[0] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.images[0]} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold leading-snug">{p.titleAr || p.title}</h2>
                  <Badge variant={p.isPublished ? "default" : "secondary"}>{p.isPublished ? "منشور" : "مسودة"}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {p.governorate} · {p.buildingType} · {p.floors} دور · {p.images.length} صور · ترتيب {p.sortOrder}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={p.isPublished} onCheckedChange={() => togglePublish(p)} />
                    نشر
                  </label>
                  <div className="flex gap-1">
                    <Button variant="outline" size="sm" onClick={() => openEdit(p)} aria-label="تعديل">
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => remove(p)} aria-label="حذف">
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? "تعديل مشروع" : "مشروع جديد"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cp-titleAr">العنوان بالعربي</Label>
              <Input id="cp-titleAr" value={form.titleAr} onChange={(e) => set("titleAr", e.target.value)} placeholder="برج سكني — مدينة نصر" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-title">العنوان (أساسي / إنجليزي) *</Label>
              <Input id="cp-title" value={form.title} onChange={(e) => set("title", e.target.value)} />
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
              <Label htmlFor="cp-sort">الترتيب (الأصغر يظهر أولاً)</Label>
              <Input id="cp-sort" type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cp-desc">الوصف بالعربي *</Label>
              <Textarea id="cp-desc" rows={5} value={form.description} onChange={(e) => set("description", e.target.value)} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>الصور (أول صورة = الغلاف)</Label>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {form.images.map((src, i) => (
                  <div key={src + i} className="relative aspect-square overflow-hidden rounded-md border bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      className="absolute end-1 top-1 rounded-full bg-black/60 p-1 text-white"
                      onClick={() => set("images", form.images.filter((_, j) => j !== i))}
                      aria-label="حذف الصورة"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed text-xs text-muted-foreground hover:bg-muted">
                  {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
                  رفع صور
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      onFiles(e.target.files);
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
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button onClick={save} disabled={saving || uploading}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              حفظ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
