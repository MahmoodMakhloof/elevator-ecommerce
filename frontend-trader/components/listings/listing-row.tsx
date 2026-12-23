"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { Pencil, Trash2, X } from "lucide-react";

import { ItemThumb } from "@/components/listings/item-thumb";
import { Money, StatusBadge } from "@/components/portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { localizedBrand, localizedName, parseWholeNumber, pluralize, secondaryName, stockLevel } from "@/lib/catalog";
import { interpolate, useI18n } from "@/lib/i18n";
import { notifyPriceGuard } from "@/lib/price-guard";
import type { SupplierListing } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

type NamedRef = { name?: string | null; nameAr?: string | null };

/** Listing as returned by GET /supplier/listings (item includes its category). */
export type Listing = Omit<SupplierListing, "item"> & {
  item: SupplierListing["item"] & {
    nameAr?: string | null;
    brandAr?: string | null;
    brandRef?: NamedRef | null;
    category: { id: string; name: string; nameAr?: string | null };
  };
};

/** Columns from xl, shared by the header line and every row, so all categories line up. */
export const LISTING_COLUMNS = "xl:grid-cols-[48px_minmax(0,1fr)_180px_110px_90px_160px_96px] xl:gap-x-4 xl:px-4";

/**
 * One product of «منتجاتي», one line at every width (docs/MONTRA_DESIGN_SYSTEM.md, the business
 * app's ListingRow): photo, name, the price edited where it stands, the stock and the «ظاهر
 * للعملاء» switch; from xl also the brand, the lead time and edit / delete. The name opens the
 * product and its hit area covers the row; the controls sit above it.
 */
export function ListingRow({
  listing,
  busy,
  hiddenFromCustomers,
  onToggle,
  onDelete,
  onSaved,
}: {
  listing: Listing;
  busy: boolean;
  /** The trader is not verified yet: live products are not shown to customers. */
  hiddenFromCustomers: boolean;
  onToggle: (listing: Listing) => void;
  onDelete: (listing: Listing) => void;
  /** What the server returned for a saved price. */
  onSaved: (listing: Listing) => void;
}) {
  const { t, locale } = useI18n();
  const [editing, setEditing] = React.useState(false);
  const name = localizedName(listing.item, locale);
  const second = [localizedBrand(listing.item, locale), secondaryName(listing.item, locale)].filter(Boolean);
  const level = stockLevel(listing.stock);
  const live = listing.status === "ACTIVE";
  const underReview = listing.status === "PENDING_REVIEW";
  const href = `/dashboard/listings/${listing.id}/edit`;

  return (
    <li
      className={cn(
        "relative grid grid-cols-[56px_auto_minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2 transition-colors hover:bg-surface xl:py-3",
        editing
          ? "[grid-template-areas:'photo_name_name_live'_'photo_price_price_live']"
          : "[grid-template-areas:'photo_name_name_live'_'photo_price_stock_live']",
        "xl:[grid-template-areas:'photo_name_price_stock_lead_live_actions']",
        LISTING_COLUMNS,
      )}
    >
      <ItemThumb
        images={listing.item.images}
        fit="contain"
        className={cn("size-14 rounded-lg bg-photo [grid-area:photo] xl:size-12", !live && !underReview && "opacity-50")}
      />

      <div className="flex min-w-0 flex-col [grid-area:name]">
        <Link
          href={href}
          className="truncate text-[15px] font-bold leading-6 text-foreground after:absolute after:inset-0 hover:text-primary focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring xl:font-medium"
        >
          {name}
        </Link>
        {second.length ? (
          <span className="hidden truncate text-xs text-muted-foreground xl:block">
            {/* Each name isolated (bdi): a Latin brand next to an Arabic name keeps its order. */}
            {second.map((part, i) => (
              <React.Fragment key={i}>
                {i > 0 ? " · " : null}
                <bdi>{part}</bdi>
              </React.Fragment>
            ))}
          </span>
        ) : null}
      </div>

      <div className="relative z-10 w-fit [grid-area:price]">
        <InlinePrice listing={listing} name={name} editing={editing} setEditing={setEditing} onSaved={onSaved} />
      </div>

      {editing ? null : (
        <div className="min-w-0 truncate text-[13px] text-muted-foreground [grid-area:stock] xl:hidden">
          {!live ? (
            <StatusBadge kind="listing" status={listing.status} />
          ) : level === "out" ? (
            <Badge variant="danger">{t.listings.outOfStock}</Badge>
          ) : level === "low" ? (
            <Badge variant="warning">{interpolate(t.listings.remaining, { n: formatNumber(listing.stock, locale) })}</Badge>
          ) : (
            interpolate(t.listings.stockShort, { n: formatNumber(listing.stock, locale) })
          )}
        </div>
      )}
      <div className="hidden items-center gap-2 [grid-area:stock] xl:flex">
        <span className={cn("numeric font-semibold", level === "out" && "text-destructive", level === "low" && "text-warning")}>
          {formatNumber(listing.stock, locale)}
        </span>
        {level !== "ok" ? (
          <Badge variant={level === "out" ? "danger" : "warning"}>{level === "out" ? t.listings.outOfStock : t.listings.lowStock}</Badge>
        ) : null}
      </div>

      <span className="hidden whitespace-nowrap text-sm [grid-area:lead] xl:block">
        {pluralize(Number(listing.leadTimeDays) || 0, t.listings.leadTime, locale, (n) => formatNumber(n, locale))}
      </span>

      <div className="relative z-10 flex items-center gap-2 [grid-area:live]">
        {underReview ? (
          <span className="hidden xl:inline-flex">
            <StatusBadge kind="listing" status={listing.status} />
          </span>
        ) : (
          <>
            <LiveSwitch
              checked={live}
              disabled={busy}
              label={interpolate(live ? t.listings.pauseAria : t.listings.activateAria, { name })}
              onChange={() => onToggle(listing)}
            />
            <span className={cn("hidden text-xs leading-4 xl:block", live && hiddenFromCustomers ? "text-warning" : "text-muted-foreground")}>
              {live && hiddenFromCustomers ? t.listings.hiddenUnverified : t.status.listing[listing.status]}
            </span>
          </>
        )}
      </div>

      <div className="relative z-10 hidden items-center justify-end gap-2 [grid-area:actions] xl:flex">
        <Button variant="outline" size="icon-sm" asChild title={t.listings.edit}>
          <Link href={href} aria-label={interpolate(t.listings.editAria, { name })}>
            <Pencil aria-hidden="true" />
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onDelete(listing)}
          disabled={busy}
          title={t.listings.delete}
          aria-label={interpolate(t.listings.deleteAria, { name })}
          className="text-destructive hover:bg-destructive-soft hover:text-destructive"
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}

/** «ظاهر للعملاء» on / off, with a 44 px hit area. */
function LiveSwitch({ checked, disabled, label, onChange }: { checked: boolean; disabled?: boolean; label: string; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="flex h-11 w-12 shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
    >
      <span className={cn("flex h-6 w-11 items-center rounded-full p-0.5 transition-colors", checked ? "justify-end bg-success" : "justify-start bg-muted-foreground")}>
        <span className="size-5 rounded-full bg-photo shadow-xs" />
      </span>
    </button>
  );
}

/** The price as a button with a dashed line under it; pressed, it becomes the field that edits it. */
function InlinePrice({
  listing,
  name,
  editing,
  setEditing,
  onSaved,
}: {
  listing: Listing;
  name: string;
  editing: boolean;
  setEditing: (on: boolean) => void;
  onSaved: (listing: Listing) => void;
}) {
  const { t, locale } = useI18n();
  const current = Math.round(Number(listing.supplierPrice));
  const [value, setValue] = React.useState(String(current));
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const button = React.useRef<HTMLButtonElement>(null);
  const label = interpolate(t.listings.quickEdit.priceLabel, { name });

  const open = () => {
    setValue(String(current));
    setError(null);
    setEditing(true);
  };
  const close = () => {
    setEditing(false);
    // Back to the price itself, so the keyboard stays where it was.
    window.setTimeout(() => button.current?.focus(), 0);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseWholeNumber(value, 1);
    if (!parsed.ok) {
      setError(parsed.error === "min" ? t.listings.priceMin : t.validation.number);
      return;
    }
    if (parsed.value === current) {
      close();
      return;
    }
    setSaving(true);
    try {
      const updated = await apiClient.updateListing(listing.id, { supplierPrice: parsed.value });
      notifyPriceGuard(updated?.priceGuard, t, locale, t.listings.listingUpdated);
      onSaved({
        ...listing,
        supplierPrice: updated?.supplierPrice ?? parsed.value,
        status: updated?.status ?? listing.status,
      });
      close();
    } catch (err) {
      toast.error(getErrorMessage(err, t, t.listings.failedToUpdateListing));
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <button
        ref={button}
        type="button"
        onClick={open}
        aria-label={interpolate(t.listings.editPriceAria, { name })}
        className="hit-44 flex h-7 items-center gap-2 border-b border-dashed border-b-muted-foreground! hover:border-b-primary! focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Money amount={listing.supplierPrice} className="text-[15px] font-bold" />
        <Pencil className="size-3.5 text-primary" aria-hidden="true" />
      </button>
    );
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-1 py-1">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
          inputMode="numeric"
          dir="ltr"
          aria-label={label}
          aria-invalid={error ? true : undefined}
          disabled={saving}
          className="numeric h-10 w-24 rounded border border-border-strong bg-card px-3 text-base font-semibold text-foreground outline-none focus-visible:border-primary! focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive!"
        />
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? <ButtonLoading /> : null}
          {t.common.save}
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" onClick={close} disabled={saving} aria-label={t.common.cancel}>
          <X aria-hidden="true" />
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
