"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  ImagePlus,
  Loader2,
  PackagePlus,
  Plus,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";

/** Enough to show a part from a few angles without turning review into a gallery crawl. */
const MAX_REQUEST_IMAGES = 5;

interface Category {
  id: string;
  name: string;
  nameAr?: string | null;
  children?: Category[];
}

interface SimilarItem {
  id: string;
  name: string;
  nameAr?: string | null;
  brand?: string | null;
  category?: { name: string; nameAr?: string | null };
}

interface ItemRequest {
  id: string;
  name: string;
  nameAr?: string | null;
  brand?: string | null;
  status: "PENDING" | "APPROVED" | "MERGED" | "REJECTED" | "CANCELLED";
  images?: string[] | null;
  rejectionReason?: string | null;
  resultingItemId?: string | null;
  category?: { name: string; nameAr?: string | null };
  createdAt: string;
}

const statusVariant: Record<ItemRequest["status"], string> = {
  PENDING: "bg-orange-500",
  APPROVED: "bg-green-600",
  MERGED: "bg-blue-500",
  REJECTED: "bg-red-500",
  CANCELLED: "bg-gray-400",
};

export default function ItemRequestsPage() {
  const { t, locale } = useI18n();
  const [requests, setRequests] = useState<ItemRequest[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [similar, setSimilar] = useState<SimilarItem[]>([]);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [form, setForm] = useState({
    name: "",
    nameAr: "",
    description: "",
    categoryId: "",
    categoryNote: "",
    brand: "",
    images: [] as string[],
  });
  const [uploadingImages, setUploadingImages] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const statusLabel = (s: ItemRequest["status"]) =>
    ({
      PENDING: t.itemRequests.statusPending,
      APPROVED: t.itemRequests.statusApproved,
      MERGED: t.itemRequests.statusMerged,
      REJECTED: t.itemRequests.statusRejected,
      CANCELLED: t.itemRequests.statusCancelled,
    })[s];

  const loadData = useCallback(async () => {
    try {
      const [reqs, cats] = await Promise.all([
        apiClient.getMyItemRequests(),
        apiClient.getCategories(),
      ]);
      setRequests(reqs);
      setCategories(cats);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Duplicate detection: debounce the name field against /item-requests/similar
  const onNameChange = (value: string) => {
    setForm((f) => ({ ...f, name: value }));
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (value.trim().length < 2) {
      setSimilar([]);
      return;
    }
    searchTimer.current = setTimeout(async () => {
      try {
        const items = await apiClient.getSimilarItems(value.trim());
        setSimilar(items);
      } catch {
        setSimilar([]);
      }
    }, 400);
  };

  /**
   * Uploads each chosen file to /upload/image and keeps the returned URLs.
   * The endpoint is JWT-only with no role restriction, so suppliers can use the
   * same one the rest of the app does.
   */
  const handleImagesChosen = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const room = MAX_REQUEST_IMAGES - form.images.length;
    if (room <= 0) {
      toast.error(t.itemRequests.maxPhotos);
      return;
    }
    const chosen = Array.from(files).slice(0, room);

    setUploadingImages(true);
    try {
      for (const file of chosen) {
        try {
          const { url } = await apiClient.uploadImage(file);
          setForm((f) => ({ ...f, images: [...f.images, url] }));
        } catch {
          // Report per file: one rejected image should not discard the others.
          toast.error(`${t.itemRequests.uploadFailed}: ${file.name}`);
        }
      }
    } finally {
      setUploadingImages(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removeImage = (url: string) =>
    setForm((f) => ({ ...f, images: f.images.filter((i) => i !== url) }));

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.categoryId) {
      toast.error(t.itemRequests.requiredFields);
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.createItemRequest({
        name: form.name.trim(),
        nameAr: form.nameAr.trim() || undefined,
        description: form.description.trim() || undefined,
        categoryId: form.categoryId,
        categoryNote: form.categoryNote.trim() || undefined,
        brand: form.brand.trim() || undefined,
        images: form.images.length > 0 ? form.images : undefined,
      });
      toast.success(t.itemRequests.submitted);
      setShowForm(false);
      setForm({
        name: "",
        nameAr: "",
        description: "",
        categoryId: "",
        categoryNote: "",
        brand: "",
        images: [],
      });
      setSimilar([]);
      await loadData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    setCancellingId(id);
    try {
      await apiClient.cancelItemRequest(id);
      toast.success(t.itemRequests.cancelled);
      await loadData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setCancellingId(null);
    }
  };

  const catName = (c?: { name: string; nameAr?: string | null }) =>
    !c ? "" : locale === "ar" && c.nameAr ? c.nameAr : c.name;

  const flatCategories: Category[] = categories.flatMap((c) => [
    c,
    ...(c.children || []),
  ]);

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
          <h1 className="text-2xl font-bold">{t.itemRequests.title}</h1>
          <p className="text-muted-foreground">{t.itemRequests.subtitle}</p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>
          <Plus className="h-4 w-4 me-2" />
          {t.itemRequests.requestNew}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>{t.itemRequests.requestNew}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-sm font-medium">
                  {t.itemRequests.name} *
                </label>
                <Input
                  value={form.name}
                  onChange={(e) => onNameChange(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium">
                  {t.itemRequests.nameAr}
                </label>
                <Input
                  value={form.nameAr}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, nameAr: e.target.value }))
                  }
                  dir="rtl"
                />
              </div>
              <div>
                <label className="text-sm font-medium">
                  {t.itemRequests.category} *
                </label>
                <select
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                  value={form.categoryId}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, categoryId: e.target.value }))
                  }
                >
                  <option value="">—</option>
                  {flatCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {catName(c)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">
                  {t.itemRequests.brand}
                </label>
                <Input
                  value={form.brand}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, brand: e.target.value }))
                  }
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-sm font-medium">
                  {t.itemRequests.description}
                </label>
                <textarea
                  className="w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-sm font-medium">
                  {t.itemRequests.categoryNote}
                </label>
                <Input
                  placeholder={t.itemRequests.categoryNotePlaceholder}
                  value={form.categoryNote}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, categoryNote: e.target.value }))
                  }
                />
              </div>

              <div className="md:col-span-2 space-y-2">
                <label className="text-sm font-medium">
                  {t.itemRequests.photos}
                </label>
                <p className="text-xs text-muted-foreground">
                  {t.itemRequests.photosHint}
                </p>

                <div className="flex flex-wrap gap-2">
                  {form.images.map((url) => (
                    <div
                      key={url}
                      className="relative h-20 w-20 overflow-hidden rounded-md border"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeImage(url)}
                        aria-label={t.itemRequests.removePhoto}
                        className="absolute end-0 top-0 rounded-bs-md bg-black/60 p-1 text-white hover:bg-black/80"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}

                  {form.images.length < MAX_REQUEST_IMAGES && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingImages}
                      className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed text-muted-foreground hover:border-primary hover:text-foreground disabled:opacity-60"
                    >
                      {uploadingImages ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-5 w-5" />
                      )}
                      <span className="text-[10px]">
                        {uploadingImages
                          ? t.itemRequests.uploading
                          : t.itemRequests.addPhotos}
                      </span>
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  className="hidden"
                  onChange={(e) => handleImagesChosen(e.target.files)}
                />
              </div>
            </div>

            {similar.length > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
                <p className="text-sm font-medium flex items-center gap-2">
                  <Search className="h-4 w-4" />
                  {t.itemRequests.similarFound}
                </p>
                {similar.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span>
                      {locale === "ar" && item.nameAr ? item.nameAr : item.name}
                      {item.brand ? ` — ${item.brand}` : ""}
                      {item.category ? ` (${catName(item.category)})` : ""}
                    </span>
                    <Link href="/dashboard/listings">
                      <Button variant="outline" size="sm">
                        {t.itemRequests.addListingInstead}
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
                {t.itemRequests.submit}
              </Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>
                {t.itemRequests.cancel}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {requests.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <PackagePlus className="h-12 w-12 text-muted-foreground mb-3" />
            <p className="text-muted-foreground">{t.itemRequests.empty}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <Card key={req.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0">
                  <p className="font-medium">
                    {locale === "ar" && req.nameAr ? req.nameAr : req.name}
                    {req.brand ? ` — ${req.brand}` : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {catName(req.category)} ·{" "}
                    {new Date(req.createdAt).toLocaleDateString(
                      locale === "ar" ? "ar-EG" : "en-US"
                    )}
                  </p>
                  {req.status === "REJECTED" && req.rejectionReason && (
                    <div className="mt-2 rounded-md border border-red-300 bg-red-50 p-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                      <span className="font-medium">
                        {t.itemRequests.rejectionReason}:
                      </span>{" "}
                      {req.rejectionReason}
                    </div>
                  )}

                  {Array.isArray(req.images) && req.images.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {req.images.map((url) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={url}
                          src={url}
                          alt=""
                          className="h-12 w-12 rounded border object-cover"
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={statusVariant[req.status]}>
                    {statusLabel(req.status)}
                  </Badge>
                  {(req.status === "APPROVED" || req.status === "MERGED") &&
                    req.resultingItemId && (
                      <Link href="/dashboard/listings">
                        <Button variant="outline" size="sm">
                          {t.itemRequests.addListingInstead}
                        </Button>
                      </Link>
                    )}
                  {req.status === "PENDING" && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={cancellingId === req.id}
                      onClick={() => handleCancel(req.id)}
                    >
                      {cancellingId === req.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <XCircle className="h-4 w-4 me-1" />
                      )}
                      {t.itemRequests.cancelRequest}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
