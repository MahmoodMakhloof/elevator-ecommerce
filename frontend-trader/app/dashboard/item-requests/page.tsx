"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { ImagePlus, Loader2, PackagePlus, Plus, Search, X, XCircle } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { ItemThumb } from "@/components/listings/item-thumb";
import {
  DateText,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  Section,
  StatusBadge,
  useConfirm,
  type ResponsiveColumn,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { CategoryPicker } from "@/components/ui/category-picker";
import { Textarea } from "@/components/ui/textarea";
import { parseAmount, useV10 } from "@/lib/i18n/v10";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { localizedBrand, localizedName, resolveImageUrl } from "@/lib/catalog";
import { interpolate, useI18n } from "@/lib/i18n";
import { formatNumber } from "@/lib/utils";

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
  brandRef?: { name?: string | null; nameAr?: string | null } | null;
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

interface RequestForm {
  name: string;
  nameAr: string;
  description: string;
  categoryId: string;
  categoryNote: string;
  brand: string;
  images: string[];
  price: string;
  stock: string;
}

const EMPTY_FORM: RequestForm = {
  name: "",
  nameAr: "",
  description: "",
  categoryId: "",
  categoryNote: "",
  brand: "",
  images: [],
  price: "",
  stock: "",
};

const listingLink = (itemId: string) => `/dashboard/listings/new?itemId=${encodeURIComponent(itemId)}`;

export default function ItemRequestsPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <ItemRequestsContent />
    </RoleGate>
  );
}

function ItemRequestsContent() {
  const { t, locale } = useI18n();
  const { confirm, confirmDialog } = useConfirm();

  const [requests, setRequests] = React.useState<ItemRequest[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<unknown>(null);

  const [showForm, setShowForm] = React.useState(false);
  const [form, setForm] = React.useState<RequestForm>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = React.useState<{ name?: string; categoryId?: string }>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [uploadingImages, setUploadingImages] = React.useState(false);
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);
  const [similar, setSimilar] = React.useState<SimilarItem[]>([]);

  const searchTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  const ids = {
    name: React.useId(),
    nameAr: React.useId(),
    category: React.useId(),
    brand: React.useId(),
    description: React.useId(),
    categoryNote: React.useId(),
    photos: React.useId(),
    price: React.useId(),
    stock: React.useId(),
  };
  const v10 = useV10();
  const priceNum = parseAmount(form.price);
  const stockNum = parseAmount(form.stock);
  const priceBad = form.price.trim() !== "" && !(Number.isFinite(priceNum) && priceNum > 0 && priceNum <= 100_000_000);
  const stockBad = form.stock.trim() !== "" && !(Number.isInteger(stockNum) && stockNum >= 0 && stockNum <= 1_000_000);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [reqs, cats] = await Promise.all([apiClient.getMyItemRequests(), apiClient.getCategories()]);
      setRequests(Array.isArray(reqs) ? reqs : []);
      setCategories(Array.isArray(cats) ? cats : []);
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [loadData]);

  const openForm = () => {
    setShowForm(true);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById(ids.nameAr)?.focus({ preventScroll: true });
    });
  };

  const closeForm = () => {
    setShowForm(false);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setSimilar([]);
  };

  // Duplicate detection: debounce either name field against /item-requests/similar.
  const lookupSimilar = (value: string) => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = value.trim();
    if (q.length < 2) {
      setSimilar([]);
      return;
    }
    searchTimer.current = setTimeout(async () => {
      try {
        const items = await apiClient.getSimilarItems(q);
        setSimilar(Array.isArray(items) ? items : []);
      } catch {
        setSimilar([]);
      }
    }, 400);
  };

  const setField = <K extends keyof RequestForm>(key: K, value: RequestForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key === "name" || key === "nameAr") {
      setFieldErrors((e) => ({ ...e, name: undefined }));
    } else if (key === "categoryId") {
      setFieldErrors((e) => ({ ...e, categoryId: undefined }));
    }
  };

  const handleImagesChosen = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const room = MAX_REQUEST_IMAGES - form.images.length;
    if (room <= 0) {
      toast.error(interpolate(t.itemRequests.maxPhotos, { max: formatNumber(MAX_REQUEST_IMAGES, locale) }));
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
          // One rejected image should not discard the others.
          toast.error(interpolate(t.itemRequests.uploadFailed, { name: file.name }));
        }
      }
    } finally {
      setUploadingImages(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removeImage = (url: string) => setForm((f) => ({ ...f, images: f.images.filter((i) => i !== url) }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: { name?: string; categoryId?: string } = {};
    // Either name is enough; Arabic is the one we ask for first.
    if (!form.name.trim() && !form.nameAr.trim()) errors.name = t.itemRequests.nameRequired;
    if (!form.categoryId) errors.categoryId = t.itemRequests.categoryRequired;
    if (priceBad || stockBad) {
      toast.error(priceBad ? v10.itemRequest.priceBad : v10.itemRequest.stockBad);
      document.getElementById(priceBad ? ids.price : ids.stock)?.focus();
      return;
    }
    if (errors.name || errors.categoryId) {
      setFieldErrors(errors);
      toast.error(t.itemRequests.fixErrors);
      document.getElementById(errors.name ? ids.nameAr : ids.category)?.focus();
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.createItemRequest({
        name: form.name.trim() || undefined,
        nameAr: form.nameAr.trim() || undefined,
        description: form.description.trim() || undefined,
        categoryId: form.categoryId,
        categoryNote: form.categoryNote.trim() || undefined,
        brand: form.brand.trim() || undefined,
        images: form.images.length > 0 ? form.images : undefined,
        ...(form.price.trim() ? { price: Math.round(priceNum * 100) / 100 } : {}),
        ...(form.stock.trim() ? { stock: stockNum } : {}),
      });
      toast.success(t.itemRequests.submitted);
      closeForm();
      await loadData();
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.itemRequests.submitFailed));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (request: ItemRequest) => {
    const { confirmed } = await confirm({
      title: t.itemRequests.cancelConfirmTitle,
      description: t.itemRequests.cancelConfirmDescription,
      confirmLabel: t.itemRequests.cancelRequest,
      tone: "destructive",
    });
    if (!confirmed) return;
    setCancellingId(request.id);
    try {
      await apiClient.cancelItemRequest(request.id);
      setRequests((current) =>
        current.map((r) => (r.id === request.id ? { ...r, status: "CANCELLED" } : r)),
      );
      toast.success(t.itemRequests.cancelled);
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.itemRequests.cancelFailed));
    } finally {
      setCancellingId(null);
    }
  };

  // ---- list ---------------------------------------------------------------
  const requestName = (r: ItemRequest) => localizedName(r, locale);

  const notes = (r: ItemRequest) => {
    if (r.status === "REJECTED" && r.rejectionReason) {
      return (
        <span className="whitespace-normal text-sm text-destructive">
          {interpolate(t.itemRequests.rejectionReason, { reason: r.rejectionReason })}
        </span>
      );
    }
    if (r.status === "MERGED") return <span className="text-sm text-muted-foreground">{t.itemRequests.mergedNote}</span>;
    if (r.status === "APPROVED") return <span className="text-sm text-muted-foreground">{t.itemRequests.approvedNote}</span>;
    return <span className="text-muted-foreground">{t.common.notAvailable}</span>;
  };

  const actions = (r: ItemRequest) => {
    if ((r.status === "APPROVED" || r.status === "MERGED") && r.resultingItemId) {
      return (
        <Button variant="outline" size="sm" asChild>
          <Link href={listingLink(r.resultingItemId)}>
            <Plus aria-hidden="true" />
            {t.itemRequests.addListingInstead}
          </Link>
        </Button>
      );
    }
    if (r.status === "PENDING") {
      return (
        <Button variant="ghost" size="sm" disabled={cancellingId === r.id} onClick={() => handleCancel(r)}>
          {cancellingId === r.id ? <ButtonLoading /> : <XCircle aria-hidden="true" />}
          {t.itemRequests.cancelRequest}
        </Button>
      );
    }
    return null;
  };

  const columns: ResponsiveColumn<ItemRequest>[] = [
    {
      key: "item",
      header: t.itemRequests.colItem,
      mobile: "title",
      cell: (r) => (
        <span className="flex min-w-0 items-center gap-3">
          <ItemThumb images={r.images} className="size-10" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium text-foreground">{requestName(r)}</span>
            {r.brand ? <span className="truncate text-xs font-normal text-muted-foreground">{r.brand}</span> : null}
          </span>
        </span>
      ),
    },
    {
      key: "category",
      header: t.itemRequests.colCategory,
      mobile: "subtitle",
      cell: (r) => localizedName(r.category, locale) || t.common.notAvailable,
    },
    { key: "date", header: t.itemRequests.colDate, cell: (r) => <DateText value={r.createdAt} /> },
    {
      key: "status",
      header: t.itemRequests.colStatus,
      mobile: "badge",
      cell: (r) => <StatusBadge kind="itemRequest" status={r.status} />,
    },
    { key: "notes", header: t.itemRequests.colNotes, cell: notes, className: "max-w-72" },
    {
      key: "actions",
      header: <span className="sr-only">{t.itemRequests.colActions}</span>,
      cell: (r) => actions(r) ?? null,
      className: "w-px whitespace-nowrap",
    },
  ];

  // ---- render -------------------------------------------------------------
  const optionalTag = (
    <span className="text-xs font-normal text-muted-foreground">({t.itemRequests.optional})</span>
  );
  const requiredMark = (
    <span className="text-destructive" aria-hidden="true">
      *
    </span>
  );

  const formSection = showForm ? (
    <form ref={formRef} onSubmit={handleSubmit} noValidate>
      <Section title={t.itemRequests.formTitle} description={t.itemRequests.formDescription}>
        <div className="flex flex-col gap-5">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor={ids.nameAr}>
                {t.itemRequests.nameAr}
                {requiredMark}
              </Label>
              <Input
                id={ids.nameAr}
                dir="rtl"
                value={form.nameAr}
                maxLength={191}
                aria-invalid={fieldErrors.name ? true : undefined}
                aria-describedby={`${ids.nameAr}-hint${fieldErrors.name ? ` ${ids.nameAr}-error` : ""}`}
                onChange={(e) => {
                  setField("nameAr", e.target.value);
                  lookupSimilar(e.target.value);
                }}
              />
              {fieldErrors.name ? (
                <p id={`${ids.nameAr}-error`} className="text-xs font-medium text-destructive">
                  {fieldErrors.name}
                </p>
              ) : null}
              <p id={`${ids.nameAr}-hint`} className="text-xs text-muted-foreground">
                {t.itemRequests.nameArHint}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor={ids.name}>
                {t.itemRequests.name}
                {optionalTag}
              </Label>
              <Input
                id={ids.name}
                dir="ltr"
                value={form.name}
                maxLength={191}
                aria-describedby={`${ids.name}-hint`}
                onChange={(e) => {
                  setField("name", e.target.value);
                  if (!form.nameAr.trim()) lookupSimilar(e.target.value);
                }}
              />
              <p id={`${ids.name}-hint`} className="text-xs text-muted-foreground">
                {t.itemRequests.nameHint}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor={ids.category}>
                {t.itemRequests.category}
                {requiredMark}
              </Label>
              {/* Leaf-only: a main category can never be approved onto, so it is
                  a heading here and nothing more. */}
              <CategoryPicker
                id={ids.category}
                categories={categories}
                value={form.categoryId}
                onSelect={(v) => setField("categoryId", v)}
                invalid={!!fieldErrors.categoryId}
                describedBy={
                  fieldErrors.categoryId ? `${ids.category}-error` : `${ids.category}-hint`
                }
              />
              {fieldErrors.categoryId ? (
                <p id={`${ids.category}-error`} className="text-xs font-medium text-destructive">
                  {fieldErrors.categoryId}
                </p>
              ) : (
                <p id={`${ids.category}-hint`} className="text-xs text-muted-foreground">
                  {t.itemRequests.categoryHint}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor={ids.brand}>
                {t.itemRequests.brand}
                {optionalTag}
              </Label>
              <Input
                id={ids.brand}
                dir="auto"
                value={form.brand}
                maxLength={191}
                onChange={(e) => setField("brand", e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2 md:col-span-2">
              <Label htmlFor={ids.description}>
                {t.itemRequests.description}
                {optionalTag}
              </Label>
              <Textarea
                id={ids.description}
                dir="auto"
                rows={3}
                value={form.description}
                placeholder={t.itemRequests.descriptionPlaceholder}
                onChange={(e) => setField("description", e.target.value)}
              />
            </div>

            <fieldset className="m-0 grid gap-4 rounded-md border border-divider p-3 md:col-span-2 md:grid-cols-2" data-testid="item-request-price">
              <legend className="px-1 text-sm font-semibold">
                {v10.itemRequest.priceTitle}
                {optionalTag}
              </legend>
              <p className="m-0 text-[13px] text-muted-foreground md:col-span-2">{v10.itemRequest.priceHint}</p>
              <div className="flex flex-col gap-2">
                <Label htmlFor={ids.price}>{v10.itemRequest.price}</Label>
                <Input
                  id={ids.price}
                  dir="ltr"
                  inputMode="decimal"
                  className="tabular-nums"
                  value={form.price}
                  aria-invalid={priceBad || undefined}
                  onChange={(e) => setField("price", e.target.value)}
                />
                {priceBad ? <p className="text-xs font-medium text-destructive">{v10.itemRequest.priceBad}</p> : null}
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={ids.stock}>{v10.itemRequest.stock}</Label>
                <Input
                  id={ids.stock}
                  dir="ltr"
                  inputMode="numeric"
                  className="tabular-nums"
                  value={form.stock}
                  aria-invalid={stockBad || undefined}
                  onChange={(e) => setField("stock", e.target.value)}
                />
                {stockBad ? <p className="text-xs font-medium text-destructive">{v10.itemRequest.stockBad}</p> : null}
              </div>
            </fieldset>

            <div className="flex flex-col gap-2 md:col-span-2">
              <Label htmlFor={ids.categoryNote}>
                {t.itemRequests.categoryNote}
                {optionalTag}
              </Label>
              <Input
                id={ids.categoryNote}
                dir="auto"
                maxLength={500}
                value={form.categoryNote}
                placeholder={t.itemRequests.categoryNotePlaceholder}
                onChange={(e) => setField("categoryNote", e.target.value)}
              />
            </div>

            <fieldset className="flex flex-col gap-2 md:col-span-2" aria-describedby={`${ids.photos}-hint`}>
              <legend className="text-sm font-medium text-foreground">
                {t.itemRequests.photos}{" "}
                <span className="text-xs font-normal text-muted-foreground">({t.itemRequests.optional})</span>
              </legend>
              <p id={`${ids.photos}-hint`} className="text-xs text-muted-foreground">
                {interpolate(t.itemRequests.photosHint, { max: formatNumber(MAX_REQUEST_IMAGES, locale) })}
              </p>
              <ul className="flex flex-wrap gap-2">
                {form.images.map((url, i) => (
                  <li key={url} className="relative size-20 overflow-hidden rounded border border-border bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveImageUrl(url) ?? undefined}
                      alt={interpolate(t.itemRequests.photoAlt, { n: formatNumber(i + 1, locale) })}
                      className="size-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(url)}
                      aria-label={t.itemRequests.removePhoto}
                      className="absolute end-1 top-1 flex size-6 items-center justify-center rounded-full bg-scrim text-scrim-foreground hover:bg-scrim/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
                {form.images.length < MAX_REQUEST_IMAGES ? (
                  <li>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingImages}
                      className="flex size-20 flex-col items-center justify-center gap-1 rounded border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                    >
                      {uploadingImages ? (
                        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ImagePlus className="size-5" aria-hidden="true" />
                      )}
                      <span className="text-[11px] leading-tight">
                        {uploadingImages ? t.itemRequests.uploading : t.itemRequests.addPhotos}
                      </span>
                    </button>
                  </li>
                ) : null}
              </ul>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => handleImagesChosen(e.target.files)}
              />
            </fieldset>
          </div>

          {similar.length > 0 ? (
            <div role="status" className="flex flex-col gap-3 rounded-md border border-warning/30 bg-warning-soft p-4">
              <p className="flex items-start gap-2 text-sm font-medium text-foreground">
                <Search className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                {t.itemRequests.similarFound}
              </p>
              <ul className="flex flex-col divide-y divide-border rounded border border-border bg-card">
                {similar.map((item) => {
                  const meta = [localizedBrand(item, locale), localizedName(item.category, locale)]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <li key={item.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <span className="flex min-w-0 flex-col">
                        <span className="font-medium text-foreground">{localizedName(item, locale)}</span>
                        {meta ? <span className="text-xs text-muted-foreground">{meta}</span> : null}
                      </span>
                      <Button variant="outline" size="sm" asChild className="w-fit">
                        <Link href={listingLink(item.id)}>
                          <Plus aria-hidden="true" />
                          {t.itemRequests.addListingInstead}
                        </Link>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={closeForm} disabled={submitting}>
              {t.itemRequests.cancel}
            </Button>
            <Button type="submit" variant="electric" disabled={submitting || uploadingImages}>
              {submitting ? <ButtonLoading /> : null}
              {submitting ? t.itemRequests.submitting : t.itemRequests.submit}
            </Button>
          </div>
        </div>
      </Section>
    </form>
  ) : null;

  let list: React.ReactNode;
  if (loading && requests.length === 0) {
    list = <LoadingState variant="list" count={4} />;
  } else if (loadError) {
    list = <ErrorState title={t.itemRequests.loadFailed} error={loadError} onRetry={loadData} />;
  } else {
    list = (
      <ResponsiveTable
        data={requests}
        columns={columns}
        getRowKey={(r) => r.id}
        empty={
          <EmptyState
            icon={<PackagePlus />}
            title={t.itemRequests.empty}
            description={t.itemRequests.emptyDescription}
            action={
              !showForm ? (
                <Button variant="electric" onClick={openForm}>
                  <Plus aria-hidden="true" />
                  {t.itemRequests.requestNew}
                </Button>
              ) : undefined
            }
          />
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {confirmDialog}
      <PageHeader
        className="mb-0 md:mb-0"
        title={t.itemRequests.title}
        description={t.itemRequests.subtitle}
        actions={
          !showForm ? (
            <Button variant="electric" onClick={openForm} disabled={loading && categories.length === 0}>
              <Plus aria-hidden="true" />
              {t.itemRequests.requestNew}
            </Button>
          ) : undefined
        }
      />

      {formSection}

      <section className="flex flex-col gap-3" aria-labelledby="item-requests-list-title">
        <h2 id="item-requests-list-title" className="text-base font-semibold tracking-tight text-foreground">
          {t.itemRequests.listTitle}
        </h2>
        {list}
      </section>
    </div>
  );
}
