"use client";

import { arabicLabel, arabicName } from "@/lib/i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  CheckCircle,
  GitMerge,
  Loader2,
  PackagePlus,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";

interface Category {
  id: string;
  name: string;
  nameAr?: string | null;
  children?: Category[];
}

/**
 * Only leaves may be approved onto: the API rejects a main category, because a
 * product hanging off one is unbrowsable. Mains stay as <optgroup> headings so
 * the admin still sees where each sub-category sits. A main with no children at
 * all is dropped — it offers nothing to choose.
 */
function leafGroups(categories: Category[]): Array<{ main: Category; leaves: Category[] }> {
  const walk = (nodes: Category[]): Category[] =>
    nodes.flatMap((node) => (node.children?.length ? walk(node.children) : [node]));
  return categories
    .map((main) => ({ main, leaves: main.children?.length ? walk(main.children) : [] }))
    .filter((group) => group.leaves.length > 0);
}

interface CatalogItem {
  id: string;
  name: string;
  brand?: string | null;
}

interface ItemRequest {
  id: string;
  name: string;
  nameAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  brand?: string | null;
  categoryId: string;
  categoryNote?: string | null;
  status: "PENDING" | "APPROVED" | "MERGED" | "REJECTED" | "CANCELLED";
  rejectionReason?: string | null;
  images?: string[] | null;
  resultingItemId?: string | null;
  createdAt: string;
  category?: { id: string; name: string; nameAr?: string | null };
  supplier?: {
    id: string;
    companyName?: string | null;
    user?: { name?: string; email?: string };
  };
}

const statusColors: Record<string, string> = {
  PENDING: "bg-orange-500",
  APPROVED: "bg-green-600",
  MERGED: "bg-blue-500",
  REJECTED: "bg-red-500",
  CANCELLED: "bg-gray-400",
};

const STATUSES = ["PENDING", "APPROVED", "MERGED", "REJECTED", "CANCELLED"] as const;

type ActionMode = { type: "approve" | "merge" | "reject"; request: ItemRequest } | null;

export default function AdminItemRequestsPage() {
  const [requests, setRequests] = useState<ItemRequest[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("PENDING");
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [mode, setMode] = useState<ActionMode>(null);

  // approve-mode editable fields
  const [edit, setEdit] = useState({
    name: "",
    nameAr: "",
    brand: "",
    categoryId: "",
  });
  // merge-mode picker
  const [mergeItemId, setMergeItemId] = useState("");
  const [itemFilter, setItemFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  // reject-mode reason
  const [reason, setReason] = useState("");
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [reqs, cats, allItems] = await Promise.all([
        apiClient.getItemRequests(statusFilter || undefined),
        apiClient.getCategories(),
        apiClient.getItems(),
      ]);
      setRequests(reqs);
      setCategories(cats);
      setItems(allItems);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || "تعذر تحميل طلبات الأصناف"
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const groupedCategories = useMemo(() => leafGroups(categories), [categories]);
  const leafIds = useMemo(
    () => new Set(groupedCategories.flatMap((g) => g.leaves.map((l) => l.id))),
    [groupedCategories]
  );
  const categoryQuery = categoryFilter.trim().toLowerCase();
  const filteredCategories = categoryQuery
    ? groupedCategories
        .map((group) => ({
          ...group,
          leaves: group.leaves.filter((leaf) =>
            `${leaf.name} ${leaf.nameAr ?? ""} ${group.main.name} ${group.main.nameAr ?? ""}`
              .toLowerCase()
              .includes(categoryQuery)
          ),
        }))
        .filter((group) => group.leaves.length > 0)
    : groupedCategories;
  /** Anything that is not an offerable leaf: a main, or a main with no children. */
  const isMainCategory = (id?: string | null) => !!id && !leafIds.has(id);

  const openAction = (type: "approve" | "merge" | "reject", request: ItemRequest) => {
    setMode({ type, request });
    setEdit({
      name: request.name,
      nameAr: request.nameAr || "",
      brand: request.brand || "",
      // The supplier may have picked a main category, which can never be
      // approved onto — leave the picker empty so the admin chooses a leaf.
      categoryId: leafIds.has(request.categoryId) ? request.categoryId : "",
    });
    setMergeItemId("");
    setItemFilter("");
    setCategoryFilter("");
    setReason("");
  };

  const runAction = async () => {
    if (!mode) return;
    setActing(true);
    try {
      if (mode.type === "approve") {
        if (!leafIds.has(edit.categoryId)) {
          toast.error("القسم اللي اختاره المورد قسم رئيسي — اختار قسم فرعي");
          setActing(false);
          return;
        }
        await apiClient.approveItemRequest(mode.request.id, {
          name: edit.name.trim() || undefined,
          nameAr: edit.nameAr.trim() || undefined,
          brand: edit.brand.trim() || undefined,
          categoryId: edit.categoryId || undefined,
        });
        toast.success("تم قبول الطلب وإنشاء الصنف");
      } else if (mode.type === "merge") {
        if (!mergeItemId) {
          toast.error("اختر الصنف الموجود للدمج معه");
          setActing(false);
          return;
        }
        await apiClient.mergeItemRequest(mode.request.id, mergeItemId);
        toast.success("تم دمج الطلب مع الصنف الموجود");
      } else {
        if (!reason.trim()) {
          toast.error("سبب الرفض مطلوب");
          setActing(false);
          return;
        }
        await apiClient.rejectItemRequest(mode.request.id, reason.trim());
        toast.success("تم رفض الطلب");
      }
      setMode(null);
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "تعذر تنفيذ الإجراء");
    } finally {
      setActing(false);
    }
  };

  const filteredItems = itemFilter.trim()
    ? items.filter((i) =>
        `${i.name} ${i.brand || ""}`
          .toLowerCase()
          .includes(itemFilter.toLowerCase())
      )
    : items;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">طلبات إضافة الأصناف</h1>
          <p className="text-muted-foreground">
            أصناف اقترحها الموردون وتنتظر المراجعة
          </p>
        </div>
        <select
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">جميع الحالات</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {arabicLabel(s)}
            </option>
          ))}
        </select>
      </div>

      {requests.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <PackagePlus className="h-12 w-12 text-muted-foreground mb-3" />
            <p className="text-muted-foreground">لا توجد طلبات أصناف</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <Card key={req.id}>
              <CardContent className="py-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">
                      {req.name}
                      {req.nameAr ? ` / ${req.nameAr}` : ""}
                      {req.brand ? ` — ${req.brand}` : ""}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {arabicName(req.category)} ·{" "}
                      {req.supplier?.companyName || req.supplier?.user?.name} ·{" "}
                      {new Date(req.createdAt).toLocaleString("ar-EG")}
                    </p>
                    {req.description && (
                      <p className="text-sm mt-1">{req.description}</p>
                    )}
                    {req.categoryNote && (
                      <p className="text-sm text-amber-700 mt-1">
                        ملاحظة التصنيف: {req.categoryNote}
                      </p>
                    )}
                    {req.rejectionReason && (
                      <p className="text-sm text-red-600 mt-1">
                        مرفوض: {req.rejectionReason}
                      </p>
                    )}

                    {/* The supplier's photos. approve() falls through to
                        request.images, so whatever is shown here is what the
                        created product will carry. */}
                    {Array.isArray(req.images) && req.images.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {req.images.map((url) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() => setPreviewImage(url)}
                            className="h-16 w-16 overflow-hidden rounded border hover:ring-2 hover:ring-primary"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`${req.name} photo`}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={statusColors[req.status]}>
                      {arabicLabel(req.status)}
                    </Badge>
                    {req.status === "PENDING" && (
                      <>
                        <Button size="sm" onClick={() => openAction("approve", req)}>
                          <CheckCircle className="h-4 w-4 me-1" /> قبول
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openAction("merge", req)}
                        >
                          <GitMerge className="h-4 w-4 me-1" /> دمج
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => openAction("reject", req)}
                        >
                          <XCircle className="h-4 w-4 me-1" /> رفض
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {mode?.request.id === req.id && (
                  <div className="rounded-md border p-4 space-y-3 bg-muted/30">
                    {mode.type === "approve" &&
                      Array.isArray(req.images) &&
                      req.images.length > 0 && (
                        <div>
                          <p className="text-sm font-medium mb-2">
                            ستُنقل الصور إلى المنتج الجديد
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {req.images.map((url) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                key={url}
                                src={url}
                                alt=""
                                className="h-16 w-16 rounded border object-cover"
                              />
                            ))}
                          </div>
                        </div>
                      )}

                    {mode.type === "approve" && (
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <label className="text-sm font-medium">الاسم (بالإنجليزية)</label>
                          <Input
                            value={edit.name}
                            onChange={(e) =>
                              setEdit((s) => ({ ...s, name: e.target.value }))
                            }
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium">الاسم (بالعربية)</label>
                          <Input
                            dir="rtl"
                            value={edit.nameAr}
                            onChange={(e) =>
                              setEdit((s) => ({ ...s, nameAr: e.target.value }))
                            }
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium">العلامة التجارية</label>
                          <Input
                            value={edit.brand}
                            onChange={(e) =>
                              setEdit((s) => ({ ...s, brand: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium">القسم</label>
                          <Input
                            placeholder="ابحث في الأقسام..."
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                          />
                          <select
                            className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                            value={leafIds.has(edit.categoryId) ? edit.categoryId : ""}
                            onChange={(e) =>
                              setEdit((s) => ({ ...s, categoryId: e.target.value }))
                            }
                          >
                            <option value="">— اختر قسمًا فرعيًا —</option>
                            {filteredCategories.map((group) => (
                              <optgroup key={group.main.id} label={arabicName(group.main)}>
                                {group.leaves.map((leaf) => (
                                  <option key={leaf.id} value={leaf.id}>
                                    {"\u00a0\u00a0"}
                                    {arabicName(leaf)}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          {isMainCategory(mode.request.categoryId) && (
                            <p className="text-sm text-amber-700">
                              القسم اللي اختاره المورد قسم رئيسي — اختار قسم فرعي
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {mode.type === "merge" && (
                      <div className="space-y-2">
                        <label className="text-sm font-medium">
                          دمج مع صنف موجود
                        </label>
                        <Input
                          placeholder="البحث في الأصناف..."
                          value={itemFilter}
                          onChange={(e) => setItemFilter(e.target.value)}
                        />
                        <select
                          className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                          value={mergeItemId}
                          onChange={(e) => setMergeItemId(e.target.value)}
                        >
                          <option value="">— اختر صنفًا —</option>
                          {filteredItems.slice(0, 50).map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name}
                              {i.brand ? ` — ${i.brand}` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {mode.type === "reject" && (
                      <div>
                        <label className="text-sm font-medium">
                          سبب الرفض *
                        </label>
                        <textarea
                          className="w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                      </div>
                    )}

                    <div className="flex gap-2">
                      <Button size="sm" onClick={runAction} disabled={acting}>
                        {acting && (
                          <Loader2 className="h-4 w-4 me-2 animate-spin" />
                        )}
                        تأكيد {arabicLabel(mode.type)}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setMode(null)}
                      >
                        إلغاء
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Full-size view — supplier photos are often the only way to tell two
          similar parts apart, and a 64px thumbnail is not enough. */}
      <Dialog
        open={!!previewImage}
        onOpenChange={(open) => !open && setPreviewImage(null)}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>الصورة المرسلة</DialogTitle>
          </DialogHeader>
          {previewImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewImage}
              alt="صورة المنتج المرسلة"
              className="max-h-[70vh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
