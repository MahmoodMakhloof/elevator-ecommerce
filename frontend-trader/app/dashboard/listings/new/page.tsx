"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Info, PackageCheck } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import {
  ListingFields,
  validateListingNumbers,
  type ListingNumberErrors,
  type ListingNumbers,
} from "@/components/listings/listing-fields";
import { EmptyState, ErrorState, LoadingState, PageHeader, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { ItemPicker } from "@/components/ui/item-picker";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n";
import { notifyPriceGuard } from "@/lib/price-guard";
import type { Item } from "@/lib/types";

const EMPTY_NUMBERS: ListingNumbers = { supplierPrice: "", stock: "", leadTimeDays: "" };

export default function NewListingPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      {/* useSearchParams needs a Suspense boundary in the App Router. */}
      <React.Suspense fallback={<LoadingState variant="detail" />}>
        <NewListingContent />
      </React.Suspense>
    </RoleGate>
  );
}

function NewListingContent() {
  const { t, locale } = useI18n();
  const searchParams = useSearchParams();
  const requestedItemId = searchParams.get("itemId") ?? "";

  const [items, setItems] = React.useState<Item[]>([]);
  const [itemsLoading, setItemsLoading] = React.useState(true);
  const [itemsError, setItemsError] = React.useState<unknown>(null);

  const [itemId, setItemId] = React.useState("");
  const [itemError, setItemError] = React.useState<string | null>(null);
  const [preselectMissing, setPreselectMissing] = React.useState(false);
  const [numbers, setNumbers] = React.useState<ListingNumbers>(EMPTY_NUMBERS);
  const [errors, setErrors] = React.useState<ListingNumberErrors>({});
  const [startStatus, setStartStatus] = React.useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [submitting, setSubmitting] = React.useState(false);

  const pickerId = React.useId();
  const statusId = React.useId();
  const itemHintId = `${pickerId}-hint`;
  const itemErrorId = `${pickerId}-error`;

  const loadItems = React.useCallback(async () => {
    setItemsLoading(true);
    setItemsError(null);
    try {
      const data = await apiClient.getAvailableItemsForListing();
      setItems(Array.isArray(data) ? data : data?.items ?? []);
    } catch (error) {
      setItemsError(error);
    } finally {
      setItemsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadItems();
  }, [loadItems]);

  // Preselect from ?itemId= (e.g. "list this item" from an item request).
  const preselectDone = React.useRef(false);
  React.useEffect(() => {
    if (preselectDone.current || itemsLoading || itemsError || !requestedItemId) return;
    preselectDone.current = true;
    if (items.some((item) => item.id === requestedItemId)) {
      setItemId(requestedItemId);
    } else {
      setPreselectMissing(true);
    }
  }, [items, itemsLoading, itemsError, requestedItemId]);

  const handleSelect = (id: string) => {
    setItemId(id);
    setItemError(null);
    setPreselectMissing(false);
  };

  const handleNumberChange = (field: keyof ListingNumbers, value: string) => {
    setNumbers((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = validateListingNumbers(numbers, t);
    const missingItem = !itemId;
    if (missingItem) setItemError(t.listings.mustSelectItem);
    if (!parsed.ok) setErrors(parsed.errors);
    if (missingItem || !parsed.ok) {
      toast.error(t.listings.fixErrors);
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiClient.createListing({
        itemId,
        ...parsed.value,
        status: startStatus,
      });
      notifyPriceGuard(created?.priceGuard, t, locale, t.listings.listingCreated);
      // Stay on the page so the supplier can add the next item quickly.
      setItems((current) => current.filter((item) => item.id !== itemId));
      setItemId("");
      setNumbers(EMPTY_NUMBERS);
      setErrors({});
      setStartStatus("ACTIVE");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.listings.failedToCreateListing));
    } finally {
      setSubmitting(false);
    }
  };

  const requestLink = (
    <Link
      href="/dashboard/item-requests"
      className="w-fit text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {t.listings.cantFindItem}
    </Link>
  );

  const header = (
    <PageHeader
      title={t.listings.newListing}
      description={t.listings.createListingDescription}
      backHref="/dashboard/listings"
      backLabel={t.listings.backToListings}
    />
  );

  if (itemsError) {
    return (
      <div>
        {header}
        <ErrorState title={t.listings.itemsLoadFailed} error={itemsError} onRetry={loadItems} />
      </div>
    );
  }

  if (!itemsLoading && items.length === 0) {
    return (
      <div>
        {header}
        <EmptyState
          icon={<PackageCheck />}
          title={t.listings.noAvailableItems}
          description={t.listings.noAvailableItemsDescription}
          action={
            <>
              <Button variant="electric" asChild>
                <Link href="/dashboard/item-requests">{t.itemRequests.requestNew}</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/dashboard/listings">{t.listings.backToListings}</Link>
              </Button>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div>
      {header}
      <form onSubmit={handleSubmit} noValidate className="flex max-w-3xl flex-col gap-5">
        <Section title={t.listings.itemSelection} description={t.listings.itemSelectionHint}>
          <div className="flex flex-col gap-3">
            <Label htmlFor={pickerId}>
              {t.listings.item}
              <span className="text-destructive" aria-hidden="true">*</span>
            </Label>
            <ItemPicker
              id={pickerId}
              items={items}
              loading={itemsLoading}
              value={itemId}
              onSelect={handleSelect}
              disabled={submitting}
              invalid={Boolean(itemError)}
              describedBy={itemError ? `${itemErrorId} ${itemHintId}` : itemHintId}
            />
            {itemError ? (
              <p id={itemErrorId} className="text-xs font-medium text-destructive">
                {itemError}
              </p>
            ) : null}
            {preselectMissing ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded border border-info/30 bg-info-soft px-3 py-2.5 text-sm text-info"
              >
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{t.listings.preselectUnavailable}</span>
              </div>
            ) : null}
            <p id={itemHintId} className="sr-only">
              {t.listings.itemSelectionHint}
            </p>
            {requestLink}
          </div>
        </Section>

        <Section title={t.listings.pricingAndStock}>
          <div className="flex flex-col gap-5">
            <ListingFields values={numbers} errors={errors} disabled={submitting} onChange={handleNumberChange} />
            <div className="flex flex-col gap-2">
              <Label htmlFor={statusId}>{t.listings.startStatus}</Label>
              <Select
                value={startStatus}
                onValueChange={(v) => setStartStatus(v as "ACTIVE" | "INACTIVE")}
                disabled={submitting}
              >
                <SelectTrigger id={statusId} className="w-full sm:w-72" aria-describedby={`${statusId}-hint`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE">{t.listings.startLive}</SelectItem>
                  <SelectItem value="INACTIVE">{t.listings.startPaused}</SelectItem>
                </SelectContent>
              </Select>
              <p id={`${statusId}-hint`} className="text-xs text-muted-foreground">
                {t.listings.statusHint}
              </p>
            </div>
          </div>
        </Section>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" type="button" asChild>
            <Link href="/dashboard/listings">{t.common.cancel}</Link>
          </Button>
          <Button type="submit" variant="electric" disabled={submitting || itemsLoading}>
            {submitting ? <ButtonLoading /> : null}
            {submitting ? t.listings.creating : t.listings.createListing}
          </Button>
        </div>
      </form>
    </div>
  );
}
