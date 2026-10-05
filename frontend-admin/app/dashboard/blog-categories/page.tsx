"use client";

import { useEffect, useMemo, useState } from "react";
import { FolderTree, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";

import type { BlogCategory } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ButtonLoading } from "@/components/ui/loading";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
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
  name: string;
  nameAr: string;
  slug: string;
  order: number;
  isActive: boolean;
}

const EMPTY: FormState = { name: "", nameAr: "", slug: "", order: 0, isActive: true };

export default function BlogCategoriesPage() {
  const { confirm, confirmDialog } = useConfirm();
  const { data, error, loading, reload } = useAsync(
    async () => ((await apiClient.getBlogCategoriesAdmin()) as BlogCategory[] | null) ?? [],
    [],
  );
  const categories = useMemo(() => data ?? [], [data]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BlogCategory | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // A failed reload (after a save or delete) keeps the previous rows; say so.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const refreshing = loading && !!data;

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

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (saving) return;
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
      void reload();
    } catch (error) {
      toast.error(`تعذّر حفظ التصنيف: ${apiErrorText(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c: BlogCategory) => {
    const { confirmed } = await confirm({
      title: "حذف التصنيف؟",
      description: `سيُحذف التصنيف «${c.name}». لن تتمكن من التراجع عن هذا الإجراء.`,
      confirmLabel: "حذف",
      tone: "destructive",
    });
    if (!confirmed) return;

    setDeletingId(c.id);
    try {
      await apiClient.deleteBlogCategory(c.id);
      toast.success("تم حذف التصنيف");
      void reload();
    } catch (error) {
      toast.error(`تعذّر حذف التصنيف: ${apiErrorText(error)}`);
    } finally {
      setDeletingId(null);
    }
  };

  const newCategoryButton = (label: string, variant: "electric" | "outline") => (
    <Button variant={variant} onClick={openCreate}>
      <Plus aria-hidden="true" />
      {label}
    </Button>
  );

  return (
    <div>
      <PageHeader
        title="تصنيفات المقالات"
        description={
          categories.length > 0 ? `${formatNumber(categories.length)} تصنيف لتنظيم مقالات المدونة` : "تنظيم المقالات حسب التصنيف"
        }
        actions={newCategoryButton("تصنيف جديد", "electric")}
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={categories}
            getRowKey={(c) => c.id}
            empty={
              <EmptyState
                icon={<FolderTree />}
                title="لا توجد تصنيفات بعد"
                description="أضف تصنيفًا لتجمع به المقالات المتشابهة في المدونة."
                action={newCategoryButton("إنشاء أول تصنيف", "outline")}
              />
            }
            columns={[
              {
                key: "name",
                header: "التصنيف",
                mobile: "title",
                cell: (c) => (
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium text-foreground" dir="auto">
                      {c.name}
                    </span>
                    {c.nameAr ? (
                      <span className="truncate text-xs font-normal text-muted-foreground" dir="rtl">
                        {c.nameAr}
                      </span>
                    ) : null}
                  </span>
                ),
              },
              {
                key: "status",
                header: "الحالة",
                mobile: "badge",
                cell: (c) => <StatusBadge status={c.isActive ? "ACTIVE" : "INACTIVE"} label={c.isActive ? undefined : "مخفي"} />,
              },
              {
                key: "slug",
                header: "الرابط المختصر",
                cell: (c) => (
                  <bdi dir="ltr" className="font-mono text-xs text-muted-foreground">
                    /{c.slug}
                  </bdi>
                ),
              },
              {
                key: "order",
                header: "الترتيب",
                cell: (c) => <span className="numeric">{formatNumber(c.order)}</span>,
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
                      disabled={refreshing}
                      aria-label={`تعديل ${c.name}`}
                      title="تعديل التصنيف"
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => void remove(c)}
                      disabled={refreshing || deletingId !== null}
                      aria-label={`حذف ${c.name}`}
                      title="حذف التصنيف"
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
        <DialogContent>
          <form onSubmit={(e) => void save(e)} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editing ? "تعديل التصنيف" : "تصنيف جديد"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="cat-name">الاسم *</Label>
                <Input id="cat-name" dir="auto" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cat-nameAr">الاسم (بالعربية)</Label>
                <Input id="cat-nameAr" dir="rtl" value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cat-slug">الرابط المختصر</Label>
                  <Input id="cat-slug" dir="ltr" placeholder="تلقائي" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cat-order">الترتيب</Label>
                  <Input id="cat-order" type="number" value={form.order} onChange={(e) => setForm({ ...form, order: Number(e.target.value) })} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="cat-active" checked={form.isActive} onCheckedChange={(c) => setForm({ ...form, isActive: c === true })} />
                <Label htmlFor="cat-active" className="cursor-pointer">نشط</Label>
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                إلغاء
              </Button>
              <Button type="submit" disabled={saving}>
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
