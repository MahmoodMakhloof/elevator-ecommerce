"use client";

import { useMemo, useState, useEffect } from "react";
import toast from "react-hot-toast";
import { CheckCircle, GitMerge, Loader2, PackagePlus, XCircle } from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { apiErrorText, arabicLabel, arabicName } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
  StatusBadge,
} from "@/components/admin";

interface Category {
  id: string;
  name: string;
  nameAr?: string | null;
  children?: Category[];
}

/**
 * Only leaves may be approved onto: the API rejects a main category, because a
 * product hanging off one is unbrowsable. Mains stay as group headings so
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

const ALL = "ALL";
const STATUSES = ["PENDING", "APPROVED", "MERGED", "REJECTED", "CANCELLED"] as const;
const MAIN_CATEGORY_WARNING = "التصنيف الذي اختاره المورد تصنيف رئيسي؛ اختر تصنيفًا فرعيًا";

type ActionMode = { type: "approve" | "merge" | "reject"; request: ItemRequest } | null;

export default function AdminItemRequestsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("PENDING");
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

  const { data, error, loading, refreshing, reload } = useAsync(async () => {
    const [reqs, cats, allItems] = await Promise.all([
      apiClient.getItemRequests(statusFilter === ALL ? undefined : statusFilter),
      apiClient.getCategories(),
      apiClient.getItems(),
    ]);
    return {
      requests: (reqs ?? []) as ItemRequest[],
      categories: (cats ?? []) as Category[],
      items: (allItems ?? []) as CatalogItem[],
    };
  }, [statusFilter]);

  // A failed reload keeps the rows on screen; say they may be stale.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const requests = data?.requests ?? [];
  const categories = useMemo(() => data?.categories ?? [], [data]);
  const items = data?.items ?? [];

  const groupedCategories = useMemo(() => leafGroups(categories), [categories]);
  const leafIds = useMemo(
    () => new Set(groupedCategories.flatMap((g) => g.leaves.map((l) => l.id))),
    [groupedCategories],
  );
  const categoryQuery = categoryFilter.trim().toLowerCase();
  const filteredCategories = categoryQuery
    ? groupedCategories
        .map((group) => ({
          ...group,
          leaves: group.leaves.filter((leaf) =>
            `${leaf.name} ${leaf.nameAr ?? ""} ${group.main.name} ${group.main.nameAr ?? ""}`
              .toLowerCase()
              .includes(categoryQuery),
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
          toast.error(MAIN_CATEGORY_WARNING);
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
      await reload();
    } catch (e) {
      toast.error(`تعذّر تنفيذ الإجراء: ${apiErrorText(e)}`);
    } finally {
      setActing(false);
    }
  };

  const filteredItems = itemFilter.trim()
    ? items.filter((i) =>
        `${i.name} ${i.brand || ""}`.toLowerCase().includes(itemFilter.toLowerCase()),
      )
    : items;

  const supplierName = (req: ItemRequest) => req.supplier?.companyName || req.supplier?.user?.name;

  return (
    <div>
      <PageHeader
        title="طلبات إضافة الأصناف"
        description="أصناف اقترحها الموردون وتنتظر المراجعة"
      />

      <FilterTabs
        className="mb-4"
        value={statusFilter}
        onChange={(v) => {
          setStatusFilter(v);
          setMode(null);
        }}
        ariaLabel="تصفية الطلبات حسب الحالة"
        options={[
          { value: ALL, label: "جميع الحالات" },
          ...STATUSES.map((s) => ({ value: s, label: arabicLabel(s) })),
        ]}
      />

      {loading && !data ? (
        <LoadingState variant="list" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<PackagePlus />}
          title="لا توجد طلبات أصناف"
          description={
            statusFilter === "PENDING"
              ? "لا توجد طلبات تنتظر المراجعة حاليًا. ستظهر هنا فور أن يقترح مورد صنفًا جديدًا."
              : "جرّب اختيار حالة أخرى."
          }
        />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ul className="flex flex-col gap-3">
            {requests.map((req) => (
              <li
                key={req.id}
                className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-foreground">
                        {req.name}
                        {req.nameAr ? ` / ${req.nameAr}` : ""}
                        {req.brand ? ` — ${req.brand}` : ""}
                      </p>
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {arabicName(req.category)}
                      {supplierName(req) ? ` · ${supplierName(req)}` : ""} ·{" "}
                      <DateText value={req.createdAt} withTime />
                    </p>
                    {req.description && <p className="mt-1 text-sm">{req.description}</p>}
                    {req.categoryNote && (
                      <p className="mt-1 text-sm text-warning-text">ملاحظة التصنيف: {req.categoryNote}</p>
                    )}
                    {req.rejectionReason && (
                      <p className="mt-1 text-sm text-destructive">سبب الرفض: {req.rejectionReason}</p>
                    )}

                    {/* The supplier's photos. approve() falls through to
                        request.images, so whatever is shown here is what the
                        created item will carry. */}
                    {Array.isArray(req.images) && req.images.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {req.images.map((url, index) => (
                          <Button
                            key={url}
                            type="button"
                            variant="outline"
                            onClick={() => setPreviewImage(url)}
                            className="size-16 overflow-hidden p-0"
                            aria-label={`عرض الصورة ${index + 1} لـ ${req.name}`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt="" className="size-full object-cover" />
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                  {req.status === "PENDING" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="success" onClick={() => openAction("approve", req)} disabled={refreshing}>
                        <CheckCircle aria-hidden="true" /> قبول
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openAction("merge", req)} disabled={refreshing}>
                        <GitMerge aria-hidden="true" /> دمج
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => openAction("reject", req)} disabled={refreshing}>
                        <XCircle aria-hidden="true" /> رفض
                      </Button>
                    </div>
                  )}
                </div>

                {mode?.request.id === req.id && (
                  <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
                    {mode.type === "approve" && Array.isArray(req.images) && req.images.length > 0 && (
                      <div>
                        <p className="mb-2 text-sm font-medium">ستُنقل الصور إلى الصنف الجديد</p>
                        <div className="flex flex-wrap gap-2">
                          {req.images.map((url) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              key={url}
                              src={url}
                              alt=""
                              className="size-16 rounded border border-border object-cover"
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {mode.type === "approve" && (
                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor={`approve-name-${req.id}`}>الاسم (بالإنجليزية)</Label>
                          <Input
                            id={`approve-name-${req.id}`}
                            dir="ltr"
                            value={edit.name}
                            onChange={(e) => setEdit((s) => ({ ...s, name: e.target.value }))}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor={`approve-name-ar-${req.id}`}>الاسم (بالعربية)</Label>
                          <Input
                            id={`approve-name-ar-${req.id}`}
                            dir="rtl"
                            value={edit.nameAr}
                            onChange={(e) => setEdit((s) => ({ ...s, nameAr: e.target.value }))}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor={`approve-brand-${req.id}`}>العلامة التجارية</Label>
                          <Input
                            id={`approve-brand-${req.id}`}
                            value={edit.brand}
                            onChange={(e) => setEdit((s) => ({ ...s, brand: e.target.value }))}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor={`approve-category-${req.id}`}>التصنيف</Label>
                          <Input
                            placeholder="ابحث في التصنيفات…"
                            aria-label="ابحث في التصنيفات"
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                          />
                          <Select
                            value={leafIds.has(edit.categoryId) ? edit.categoryId : ""}
                            onValueChange={(value) => setEdit((s) => ({ ...s, categoryId: value }))}
                          >
                            <SelectTrigger id={`approve-category-${req.id}`} className="w-full">
                              <SelectValue placeholder="اختر تصنيفًا فرعيًا" />
                            </SelectTrigger>
                            <SelectContent>
                              {filteredCategories.map((group) => (
                                <SelectGroup key={group.main.id}>
                                  <SelectLabel>{arabicName(group.main)}</SelectLabel>
                                  {group.leaves.map((leaf) => (
                                    <SelectItem key={leaf.id} value={leaf.id} className="ps-6">
                                      {arabicName(leaf)}
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              ))}
                            </SelectContent>
                          </Select>
                          {isMainCategory(mode.request.categoryId) && (
                            <p className="text-sm text-warning-text">{MAIN_CATEGORY_WARNING}</p>
                          )}
                        </div>
                      </div>
                    )}

                    {mode.type === "merge" && (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor={`merge-item-${req.id}`}>دمج مع صنف موجود</Label>
                        <Input
                          placeholder="ابحث في الأصناف…"
                          aria-label="ابحث في الأصناف"
                          value={itemFilter}
                          onChange={(e) => setItemFilter(e.target.value)}
                        />
                        <Select value={mergeItemId} onValueChange={setMergeItemId}>
                          <SelectTrigger id={`merge-item-${req.id}`} className="w-full">
                            <SelectValue placeholder="اختر صنفًا" />
                          </SelectTrigger>
                          <SelectContent>
                            {filteredItems.slice(0, 50).map((i) => (
                              <SelectItem key={i.id} value={i.id}>
                                {i.name}
                                {i.brand ? ` — ${i.brand}` : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {mode.type === "reject" && (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor={`reject-reason-${req.id}`}>سبب الرفض *</Label>
                        <Textarea
                          id={`reject-reason-${req.id}`}
                          className="min-h-[80px]"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                      </div>
                    )}

                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant={mode.type === "reject" ? "destructive" : "default"}
                        onClick={() => void runAction()}
                        disabled={acting || refreshing}
                      >
                        {acting && <Loader2 className="animate-spin" aria-hidden="true" />}
                        تأكيد {arabicLabel(mode.type)}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setMode(null)}>
                        إلغاء
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Full-size view — supplier photos are often the only way to tell two
          similar parts apart, and a 64px thumbnail is not enough. */}
      <Dialog open={!!previewImage} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>الصورة المرسلة</DialogTitle>
          </DialogHeader>
          {previewImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewImage}
              alt="صورة الصنف المرسلة"
              className="max-h-[70vh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
