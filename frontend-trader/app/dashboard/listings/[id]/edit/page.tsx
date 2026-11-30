"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { AlertTriangle, Clock, SearchX } from "lucide-react";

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
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  PageHeader,
  Section,
  StatusBadge,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiClient } from "@/lib/api/client";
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

/**
 * «سعر الفنيين»: optional price for verified technicians/companies, same basis
 * as supplierPrice and lower than it (backend pricing-engine/pro-pricing.ts).
 */
function proText(v: unknown): string {
  const n = Number(v);
  return v === null || v === undefined || !Number.isFinite(n) || n <= 0 ? "" : String(n);
}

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
  const [proPrice, setProPrice] = React.useState("");
  const [proError, setProError] = React.useState<string | null>(null);
  const proId = React.useId();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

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
      setProPrice(proText((data as { proPrice?: unknown }).proPrice));
      setProError(null);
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

    const proValue = proPrice.trim() ? Number(proPrice.trim().replace(",", ".")) : null;
    if (proValue !== null && (!Number.isFinite(proValue) || proValue <= 0 || proValue >= parsed.value.supplierPrice)) {
      setProError(L("سعر الفنيين يجب أن يكون أكبر من صفر وأقل من السعر العادي.", "The pro price must be above zero and below the regular price."));
      toast.error(t.listings.fixErrors);
      return;
    }
    setProError(null);

    const payload: {
      supplierPrice?: number;
      proPrice?: number | null;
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
    const currentPro = proText((listing as { proPrice?: unknown }).proPrice);
    if ((proValue === null ? "" : String(proValue)) !== currentPro) {
      payload.proPrice = proValue;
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

  const header = (meta?: React.ReactNode) => (
    <PageHeader
      title={t.listings.editListing}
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
      {header(<StatusBadge kind="listing" status={listing.status} />)}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="order-2 flex flex-col gap-5 lg:order-1 lg:col-span-2">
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

                <div className="flex flex-col gap-2">
                  <Label htmlFor={proId}>{L("سعر الفنيين (اختياري)", "Pro price (optional)")}</Label>
                  <Input
                    id={proId}
                    dir="ltr"
                    inputMode="decimal"
                    className="w-full sm:w-72"
                    value={proPrice}
                    disabled={saving}
                    aria-invalid={!!proError}
                    aria-describedby={`${proId}-hint`}
                    onChange={(e) => setProPrice(e.target.value.replace(/[^0-9.,]/g, ""))}
                  />
                  <p id={`${proId}-hint`} className="text-xs text-muted-foreground">
                    {L(
                      "سعر أقل يراه الفنيون والشركات الموثّقون بشارة «سعر الفنيين». اتركه فارغًا إن لم ترغب.",
                      "A lower price verified technicians and companies see with a «Pro price» badge. Leave empty for none.",
                    )}
                  </p>
                  {proError ? <p className="text-xs text-destructive">{proError}</p> : null}
                </div>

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

        <Section title={t.listings.itemInformation} className="order-1 h-fit lg:order-2">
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
      </div>
    </div>
  );
}
