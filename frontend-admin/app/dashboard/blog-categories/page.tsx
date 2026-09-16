"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Plus, Edit, Trash2, FolderTree } from "lucide-react";
import { toast } from "react-hot-toast";
import type { BlogCategory } from "@/lib/types";

interface FormState {
  name: string;
  nameAr: string;
  slug: string;
  order: number;
  isActive: boolean;
}

const EMPTY: FormState = { name: "", nameAr: "", slug: "", order: 0, isActive: true };

export default function BlogCategoriesPage() {
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BlogCategory | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getBlogCategoriesAdmin();
      setCategories(data || []);
    } catch {
      toast.error("تعذر تحميل التصنيفات");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setOpen(true);
  };

  const openEdit = (c: BlogCategory) => {
    setEditing(c);
    setForm({
      name: c.name,
      nameAr: c.nameAr ?? "",
      slug: c.slug,
      order: c.order,
      isActive: c.isActive,
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.name.trim()) {
      toast.error("الاسم مطلوب");
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      nameAr: form.nameAr.trim() || undefined,
      slug: form.slug.trim() || undefined,
      order: Number(form.order) || 0,
      isActive: form.isActive,
    };
    try {
      if (editing) {
        await apiClient.updateBlogCategory(editing.id, payload);
        toast.success("تم تحديث التصنيف");
      } else {
        await apiClient.createBlogCategory(payload);
        toast.success("تم إنشاء التصنيف");
      }
      setOpen(false);
      load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "تعذر حفظ التصنيف");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c: BlogCategory) => {
    if (!confirm(`حذف التصنيف «${c.name}»؟`)) return;
    try {
      await apiClient.deleteBlogCategory(c.id);
      toast.success("تم حذف التصنيف");
      load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "تعذر حذف التصنيف");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">تصنيفات المقالات</h1>
          <p className="text-muted-foreground mt-1">تنظيم المقالات حسب التصنيف</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4 me-2" />
          تصنيف جديد
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : categories.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <FolderTree className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground">لا توجد تصنيفات بعد</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {categories.map((c) => (
            <Card key={c.id}>
              <CardContent className="flex items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{c.name}</span>
                    {c.nameAr && <span className="text-sm text-muted-foreground">· {c.nameAr}</span>}
                    <Badge variant={c.isActive ? "default" : "secondary"}>
                      {c.isActive ? "نشط" : "مخفي"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">/{c.slug} · الترتيب {c.order}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => openEdit(c)}>
                  <Edit className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="sm" onClick={() => remove(c)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "تعديل التصنيف" : "تصنيف جديد"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cat-name">الاسم *</Label>
              <Input id="cat-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cat-nameAr">الاسم (بالعربية)</Label>
              <Input id="cat-nameAr" dir="rtl" value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="cat-slug">الرابط المختصر</Label>
                <Input id="cat-slug" placeholder="تلقائي" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cat-order">الطلب</Label>
                <Input id="cat-order" type="number" value={form.order} onChange={(e) => setForm({ ...form, order: Number(e.target.value) })} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="cat-active" checked={form.isActive} onCheckedChange={(c) => setForm({ ...form, isActive: c === true })} />
              <Label htmlFor="cat-active" className="cursor-pointer">نشط</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
            <Button onClick={save} disabled={saving}>{saving ? "جارٍ الحفظ…" : "حفظ"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
