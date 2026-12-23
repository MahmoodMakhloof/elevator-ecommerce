"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { AlertTriangle, Clock, History, SearchX, Trash2 } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { ItemThumb } from "@/components/listings/item-thumb";
import {
  ListingFields,
  validateListingNumbers,
  type ListingNumberErrors,
  type ListingNumbers,
} from "@/components/listings/listing-fields";
import {
  EmptyState,
  DateText,
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  Money,
  PageHeader,
  Section,
  StatusBadge,
  useConfirm,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiClient, type ListingPriceHistoryEntry } from "@/lib/api/client";
import { getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { localizedBrand, localizedDescription, localizedName, secondaryName } from "@/lib/catalog";
import { useI18n } from "@/lib/i18n";
import { notifyPriceGuard } from "@/lib/price-guard";
import type { SupplierListing } from "@/lib/types";

type NamedRef = { name?: string | null; nameAr?: string | null };

type Listing = Omit<SupplierListing, "item"> & {
  item: SupplierListing["item"] & {
    nameAr?: string | null;
    brandAr?: string | null;
    brandRef?: NamedRef | null;
    category?: { id: string; name: string; nameAr?: string | null } | null;
  };
};

type EditableStatus = "ACTIVE" | "INACTIVE";

function toNumbers(listing: Listing): ListingNumbers {
  return {
    supplierPrice: String(Math.round(Number(listing.supplierPrice))),
    stock: String(listing.stock),
    leadTimeDays: String(listing.leadTimeDays),
  };
}

export default function EditListingPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <EditListingContent />
    </RoleGate>
  );
}

function EditListingContent() {
  const router = useRouter();
  const params = useParams();
  const listingId = params.id as string;
  const { t, locale } = useI18n();
  const { confirm, confirmDialog } = useConfirm();

  const [listing, setListing] = React.useState<Listing | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<unknown>(null);

  const [numbers, setNumbers] = React.useState<ListingNumbers>({ supplierPrice: "", stock: "", leadTimeDays: "" });
  const [errors, setErrors] = React.useState<ListingNumberErrors>({});
  const [status, setStatus] = React.useState<EditableStatus>("ACTIVE");
  /** Stock as loaded; sent as expectedStock so concurrent order changes are detected. */
  const [loadedStock, setLoadedStock] = React.useState<number>(0);
  const [stockConflict, setStockConflict] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const stockRef = React.useRef<HTMLInputElement>(null);
  const statusId = React.useId();

  const loadListing = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data: Listing = await apiClient.getListing(listingId);
      setListing(data);
      setNumbers(toNumbers(data));
      setLoadedStock(data.stock);
      setStatus(data.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
      setErrors({});
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, [listingId]);

  React.useEffect(() => {
    loadListing();
  }, [loadListing]);

  const underReview = listing?.status === "PENDING_REVIEW";

  const handleNumberChange = (field: keyof ListingNumbers, value: string) => {
    setNumbers((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (field === "stock") setStockConflict(false);
  };

  /** After a 409: take the fresh stock (and status) but keep the supplier's other edits. */
  const refreshStock = async () => {
    try {
      const fresh: Listing = await apiClient.getListing(listingId);
      setListing(fresh);
      setLoadedStock(fresh.stock);
      setNumbers((current) => ({ ...current, stock: String(fresh.stock) }));
    } catch {
      /* keep the form as is; the supplier can reload */
    }
    setStockConflict(true);
    stockRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listing) return;
    const parsed = validateListingNumbers(numbers, t);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      toast.error(t.listings.fixErrors);
      return;
    }

    const payload: {
      supplierPrice?: number;
      stock?: number;
      leadTimeDays?: number;
      status?: string;
      expectedStock?: number;
    } = {};
    if (parsed.value.supplierPrice !== Math.round(Number(listing.supplierPrice))) {
      payload.supplierPrice = parsed.value.supplierPrice;
    }
    if (parsed.value.stock !== listing.stock) {
      payload.stock = parsed.value.stock;
      payload.expectedStock = loadedStock;
    }
    if (parsed.value.leadTimeDays !== listing.leadTimeDays) {
      payload.leadTimeDays = parsed.value.leadTimeDays;
    }
    // Status is only sent when the supplier changed it, and never while under review.
    if (!underReview && status !== listing.status) {
      payload.status = status;
    }

    if (Object.keys(payload).length === 0) {
      toast(t.listings.noChanges);
      return;
    }

    setSaving(true);
    try {
      const updated = await apiClient.updateListing(listingId, payload);
      notifyPriceGuard(updated?.priceGuard, t, locale, t.listings.listingUpdated);
      router.push("/dashboard/listings");
    } catch (error) {
      if (getErrorStatus(error) === 409 && payload.stock !== undefined) {
        toast.error(t.listings.stockConflict, { duration: 7000 });
        await refreshStock();
      } else {
        toast.error(getErrorMessage(error, t, t.listings.failedToUpdateListing));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const { confirmed } = await confirm({
      title: t.listings.deleteListing,
      description: t.listings.confirmDelete,
      confirmLabel: t.listings.deleteConfirm,
      tone: "destructive",
    });
    if (!confirmed) return;
    setSaving(true);
    try {
      await apiClient.deleteListing(listingId);
      toast.success(t.listings.listingDeleted);
      router.push("/dashboard/listings");
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.listings.deleteFailed));
      setSaving(false);
    }
  };

  // The product's own name once it is loaded: on phones the price comes right under it.
  const header = (meta?: React.ReactNode, name?: string) => (
    <PageHeader
      title={name || t.listings.editListing}
      description={t.listings.updatePricingDescription}
      backHref="/dashboard/listings"
      backLabel={t.listings.backToListings}
      meta={meta}
    />
  );

  if (loading && !listing) {
    return <LoadingState variant="detail" />;
  }

  if (loadError || !listing) {
    const notFound = getErrorStatus(loadError) === 404;
    return (
      <div>
        {header()}
        {notFound ? (
          <EmptyState
            icon={<SearchX />}
            title={t.listings.listingNotFound}
            action={
              <Button variant="outline" asChild>
                <Link href="/dashboard/listings">{t.listings.backToListings}</Link>
              </Button>
            }
          />
        ) : (
          <ErrorState title={t.listings.failedToLoadListing} error={loadError} onRetry={loadListing} />
        )}
      </div>
    );
  }

  const itemName = localizedName(listing.item, locale);
  const otherName = secondaryName(listing.item, locale);
  const brand = localizedBrand(listing.item, locale);
  const category = localizedName(listing.item.category, locale);

  return (
    <div>
      {confirmDialog}
      {header(<StatusBadge kind="listing" status={listing.status} />, itemName)}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5 lg:col-span-2">
          {underReview ? (
            <div
              role="status"
              className="flex items-start gap-3 rounded-md border border-info/30 bg-info-soft p-4 text-sm"
            >
              <Clock className="mt-0.5 size-5 shrink-0 text-info" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <p className="font-semibold text-info">{t.listings.underReviewTitle}</p>
                <p className="leading-relaxed text-foreground/80">{t.listings.underReviewBanner}</p>
              </div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
            <Section title={t.listings.pricingAndStock}>
              <div className="flex flex-col gap-5">
                {stockConflict ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-warning"
                  >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{t.listings.stockConflict}</span>
                  </div>
                ) : null}

                <ListingFields
                  values={numbers}
                  errors={errors}
                  disabled={saving}
                  onChange={handleNumberChange}
                  stockRef={stockRef}
                />

                {!underReview ? (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={statusId}>{t.listings.status}</Label>
                    <Select
                      value={status}
                      onValueChange={(v) => setStatus(v as EditableStatus)}
                      disabled={saving}
                    >
                      <SelectTrigger
                        id={statusId}
                        className="w-full sm:w-72"
                        aria-describedby={`${statusId}-hint`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ACTIVE">{t.status.listing.ACTIVE}</SelectItem>
                        <SelectItem value="INACTIVE">{t.status.listing.INACTIVE}</SelectItem>
                      </SelectContent>
                    </Select>
                    <p id={`${statusId}-hint`} className="text-xs text-muted-foreground">
                      {t.listings.statusHint}
                    </p>
                  </div>
                ) : null}
              </div>
            </Section>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="ghost"
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="text-destructive hover:bg-destructive-soft hover:text-destructive sm:me-auto"
              >
                <Trash2 aria-hidden="true" />
                {t.listings.deleteConfirm}
              </Button>
              <Button variant="outline" type="button" asChild>
                <Link href="/dashboard/listings">{t.common.cancel}</Link>
              </Button>
              <Button type="submit" variant="electric" disabled={saving}>
                {saving ? <ButtonLoading /> : null}
                {saving ? t.listings.saving : t.listings.saveChanges}
              </Button>
            </div>
          </form>
        </div>

        <div className="flex h-fit flex-col gap-5">
        <Section title={t.listings.itemInformation} className="h-fit">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <ItemThumb images={listing.item.images} alt={itemName} fit="contain" className="size-20 bg-card" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="font-semibold text-foreground">{itemName}</span>
                {otherName ? <span className="text-sm text-muted-foreground">{otherName}</span> : null}
              </div>
            </div>
            {localizedDescription(listing.item, locale) ? (
              <bdi dir="auto" className="whitespace-pre-line text-sm leading-relaxed text-foreground/85">
                {localizedDescription(listing.item, locale)}
              </bdi>
            ) : null}
            <InfoList>
              <InfoRow label={t.listings.category} value={category} />
              <InfoRow label={t.listings.brand} value={brand} />
              <InfoRow label={t.listings.status} value={<StatusBadge kind="listing" status={listing.status} />} />
            </InfoList>
          </div>
        </Section>

        <PriceHistory listingId={listingId} className="h-fit" />
        </div>
      </div>
    </div>
  );
}

const HISTORY_LIMIT = 15;
const VERDICT_CLASS: Record<string, string> = {
  OK: "text-success",
  WARN: "text-warning",
  REVIEW: "text-destructive",
};

/**
 * «سجل الأسعار»: the last price changes of this listing with the price-guard verdict
 * (GET /supplier/listings/:id/price-history), as in the business app's product screen.
 */
function PriceHistory({ listingId, className }: { listingId: string; className?: string }) {
  const { t } = useI18n();
  const [rows, setRows] = React.useState<ListingPriceHistoryEntry[] | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    setError(null);
    apiClient.getListingPriceHistory(listingId).then(
      (data) => !cancelled && setRows(Array.isArray(data) ? data : []),
      (err: unknown) => !cancelled && setError(err),
    );
    return () => {
      cancelled = true;
    };
  }, [listingId, attempt]);

  return (
    <Section title={t.listings.priceHistory} icon={<History />} className={className} flush>
      {error ? (
        <ErrorState compact className="m-4 sm:m-5" error={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : rows === null ? (
        <LoadingState variant="list" count={3} className="p-4 sm:p-5" />
      ) : rows.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground sm:px-5">{t.listings.priceHistoryEmpty}</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.slice(0, HISTORY_LIMIT).map((h) => (
            <li key={h.id} className="flex items-center gap-3 px-4 py-2.5 text-sm sm:px-5">
              <DateText value={h.createdAt} withTime className="flex-1 text-xs text-muted-foreground" />
              <span className="flex items-baseline gap-1.5">
                {h.oldPrice !== null && h.oldPrice !== undefined ? (
                  <Money amount={h.oldPrice} className="text-xs text-muted-foreground line-through" />
                ) : null}
                <Money amount={h.newPrice} className="font-semibold" />
              </span>
              <span className={`w-20 text-end text-xs font-medium ${VERDICT_CLASS[h.verdict] ?? "text-muted-foreground"}`}>
                {t.listings.priceHistoryVerdict[h.verdict as keyof typeof t.listings.priceHistoryVerdict] ?? h.verdict}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
