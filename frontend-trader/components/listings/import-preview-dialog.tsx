"use client";

import * as React from "react";
import { Clock, Info, RefreshCw } from "lucide-react";

import { FilterTabs, Money, SearchInput } from "@/components/portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ButtonLoading } from "@/components/ui/loading";
import { ItemThumb } from "@/components/listings/item-thumb";
import type { ImportEdits, ImportPreview, ImportPreviewRow } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import { toLatinDigits } from "@/lib/latin-digits";
import { cn, formatNumber } from "@/lib/utils";

/** Rows rendered at once; a full catalog sheet is ~1,300 rows of inputs. */
const PAGE_SIZE = 100;

type Filter = "ALL" | "NEW" | "UPDATE" | "REVIEW" | "ERRORS";

/** Raw input text per row, so a half-typed "12." is not lost. */
type Draft = { price?: string; stock?: string };

const hasError = (row: ImportPreviewRow) => Boolean(row.error || row.errorCode);

const parsePrice = (text: string) => {
  const clean = toLatinDigits(text).replace(/,/g, "").trim();
  const n = Number(clean);
  return clean !== "" && Number.isFinite(n) && n > 0 ? n : null;
};
const parseStock = (text: string) => {
  const clean = toLatinDigits(text).replace(/,/g, "").trim();
  const n = Number(clean);
  return clean !== "" && Number.isInteger(n) && n >= 0 ? n : null;
};

export interface ImportPreviewDialogProps {
  preview: ImportPreview | null;
  applying: boolean;
  rechecking: boolean;
  /** Dry-run again with the edits so verdicts reflect the new values. */
  onRecheck: (edits: ImportEdits) => void;
  onApply: (edits: ImportEdits) => void;
  onClose: () => void;
}

/**
 * Preview of an Excel import where the supplier controls every row: untick
 * it, or change its price and stock, before anything is written. Edits and
 * unticks are keyed by the row's number in the file and sent with the same
 * file on commit. Mount with a `key` per file so a new file starts clean.
 */
export function ImportPreviewDialog({
  preview,
  applying,
  rechecking,
  onRecheck,
  onApply,
  onClose,
}: ImportPreviewDialogProps) {
  const { t, locale } = useI18n();
  const rows = React.useMemo(() => preview?.rows ?? [], [preview]);
  const summary = preview?.summary;

  const [drafts, setDrafts] = React.useState<Record<number, Draft>>({});
  /** Rows edited since the last (re)check — their verdict is stale. */
  const [stale, setStale] = React.useState<Set<number>>(new Set());
  /** Rows the supplier unticked. Rows with errors start unticked. */
  const [unticked, setUnticked] = React.useState<Set<number>>(new Set());
  const [filter, setFilter] = React.useState<Filter>("ALL");
  const [search, setSearch] = React.useState("");
  const [visible, setVisible] = React.useState(PAGE_SIZE);
  const initialised = React.useRef(false);

  // Error rows start unticked — once, on the first preview of this file. A
  // re-check keeps whatever the supplier chose.
  React.useEffect(() => {
    if (initialised.current || rows.length === 0) return;
    initialised.current = true;
    setUnticked(new Set(rows.filter(hasError).map((r) => r.row)));
  }, [rows]);

  React.useEffect(() => setVisible(PAGE_SIZE), [filter, search]);

  const priceText = (row: ImportPreviewRow) =>
    drafts[row.row]?.price ?? (Number.isFinite(row.supplier_price) ? String(row.supplier_price) : "");
  const stockText = (row: ImportPreviewRow) =>
    drafts[row.row]?.stock ?? (Number.isFinite(row.stock) ? String(row.stock) : "");

  const counts = React.useMemo(
    () => ({
      ALL: rows.length,
      NEW: rows.filter((r) => !hasError(r) && r.change === "NEW").length,
      UPDATE: rows.filter((r) => !hasError(r) && r.change === "UPDATE").length,
      REVIEW: rows.filter((r) => !hasError(r) && r.verdict === "REVIEW").length,
      ERRORS: rows.filter(hasError).length,
    }),
    [rows],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "NEW" && (hasError(r) || r.change !== "NEW")) return false;
      if (filter === "UPDATE" && (hasError(r) || r.change !== "UPDATE")) return false;
      if (filter === "REVIEW" && (hasError(r) || r.verdict !== "REVIEW")) return false;
      if (filter === "ERRORS" && !hasError(r)) return false;
      return !q || r.item_name.toLowerCase().includes(q) || r.item_id.toLowerCase().includes(q);
    });
  }, [rows, filter, search]);

  const selected = rows.filter((r) => !unticked.has(r.row));
  const invalidSelected = selected.filter(
    (r) => parsePrice(priceText(r)) === null || parseStock(stockText(r)) === null,
  );

  const edit = (row: ImportPreviewRow, field: keyof Draft, typed: string) => {
    // Arabic-keyboard digits show (and are sent) as Western digits.
    const value = toLatinDigits(typed);
    setDrafts((d) => ({ ...d, [row.row]: { ...d[row.row], [field]: value } }));
    setStale((s) => new Set(s).add(row.row));
    // Editing a row means the supplier wants it.
    setUnticked((u) => {
      if (!u.has(row.row)) return u;
      const next = new Set(u);
      next.delete(row.row);
      return next;
    });
  };

  const setTicked = (rowNumbers: number[], ticked: boolean) =>
    setUnticked((u) => {
      const next = new Set(u);
      rowNumbers.forEach((n) => (ticked ? next.delete(n) : next.add(n)));
      return next;
    });

  /** Overrides for every edited row whose text parses; invalid ones are blocked before sending. */
  const overrides = () => {
    const out: NonNullable<ImportEdits["overrides"]> = {};
    for (const [key, draft] of Object.entries(drafts)) {
      const entry: { supplierPrice?: number; stock?: number } = {};
      const price = draft.price !== undefined ? parsePrice(draft.price) : null;
      const stock = draft.stock !== undefined ? parseStock(draft.stock) : null;
      if (price !== null) entry.supplierPrice = price;
      if (stock !== null) entry.stock = stock;
      if (Object.keys(entry).length > 0) out[Number(key)] = entry;
    }
    return out;
  };

  const handleRecheck = () => {
    // Unticks stay client-side so an unticked row can still be ticked again.
    onRecheck({ overrides: overrides() });
    setStale(new Set());
  };

  const handleApply = () =>
    onApply({
      // Unticked rows that the server still lists; rows it dropped as
      // unchanged need no untick.
      exclude: rows.filter((r) => unticked.has(r.row)).map((r) => r.row),
      overrides: overrides(),
    });

  const verdictBadge = (row: ImportPreviewRow) => {
    if (stale.has(row.row)) return <Badge variant="neutral">{t.listings.importEdited}</Badge>;
    if (hasError(row)) return <Badge variant="danger">{t.listings.importVerdictError}</Badge>;
    if (row.verdict === "REVIEW") return <Badge variant="info">{t.listings.importVerdictReview}</Badge>;
    if (row.verdict === "WARN") return <Badge variant="warning">{t.listings.importVerdictWarn}</Badge>;
    return <Badge variant="success">{t.listings.importVerdictOk}</Badge>;
  };

  const deviation = (row: ImportPreviewRow) => {
    const pct = row.deviationPct;
    if (stale.has(row.row) || pct === null || pct === undefined || !Number.isFinite(pct)) return null;
    return (
      <span className="text-xs text-muted-foreground">
        {t.listings.importColDeviation}:{" "}
        <bdi className="numeric">
          {formatNumber(pct / 100, locale, {
            style: "percent",
            signDisplay: "exceptZero",
            maximumFractionDigits: 0,
          })}
        </bdi>
      </span>
    );
  };

  const skippedNotes = [
    summary?.skipped ? interpolate(t.listings.importSkipped, { n: formatNumber(summary.skipped, locale) }) : null,
    summary?.unchanged
      ? interpolate(t.listings.importUnchanged, { n: formatNumber(summary.unchanged, locale) })
      : null,
  ].filter(Boolean);

  const filterOptions = (
    [
      ["ALL", t.listings.importFilterAll],
      ["NEW", t.listings.importFilterNew],
      ["UPDATE", t.listings.importFilterUpdate],
      ["REVIEW", t.listings.importFilterReview],
      ["ERRORS", t.listings.importFilterErrors],
    ] as const
  )
    .filter(([value]) => value === "ALL" || counts[value] > 0)
    .map(([value, label]) => ({ value, label, count: counts[value] }));

  const shown = filtered.slice(0, visible);
  const busy = applying || rechecking;

  let applyLabel: React.ReactNode = interpolate(t.listings.importApplyCount, {
    n: formatNumber(selected.length, locale),
  });
  if (applying) applyLabel = t.listings.importApplying;
  else if (rows.length === 0) applyLabel = t.listings.importNothingToApply;
  else if (selected.length === 0) applyLabel = t.listings.importNothingSelected;
  else if (invalidSelected.length > 0) applyLabel = t.listings.importFixInvalid;

  return (
    <Dialog open={preview !== null} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="flex max-h-[92dvh] max-w-5xl flex-col">
        <DialogHeader>
          <DialogTitle>{t.listings.importPreviewTitle}</DialogTitle>
          <DialogDescription>{t.listings.importPreviewSubtitle}</DialogDescription>
        </DialogHeader>

        {skippedNotes.length > 0 ? (
          <div className="flex items-start gap-2 rounded border border-border bg-muted px-3 py-2 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{skippedNotes.join(" · ")}</span>
          </div>
        ) : null}

        {counts.REVIEW > 0 ? (
          <div className="flex items-start gap-2 rounded border border-info/30 bg-info-soft px-3 py-2.5 text-sm text-info">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{interpolate(t.listings.importSummaryFlagged, { n: formatNumber(counts.REVIEW, locale) })}</span>
          </div>
        ) : null}

        {stale.size > 0 ? (
          <div className="flex flex-col gap-2 rounded border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-warning sm:flex-row sm:items-center sm:justify-between">
            <span>{interpolate(t.listings.importEditedBanner, { n: formatNumber(stale.size, locale) })}</span>
            <Button size="sm" variant="secondary" onClick={handleRecheck} disabled={busy}>
              {rechecking ? <ButtonLoading /> : <RefreshCw aria-hidden="true" />}
              {rechecking ? t.listings.importRechecking : t.listings.importRecheck}
            </Button>
          </div>
        ) : null}

        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t.listings.importNothingChanged}</p>
        ) : (
          <>
            <FilterTabs
              value={filter}
              onChange={setFilter}
              options={filterOptions}
              ariaLabel={t.listings.importColVerdict}
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={t.listings.searchItems}
                className="sm:max-w-xs"
              />
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>
                  {interpolate(t.listings.importSelectedCount, {
                    n: formatNumber(selected.length, locale),
                    total: formatNumber(rows.length, locale),
                  })}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setTicked(filtered.map((r) => r.row), true)}
                  disabled={busy}
                >
                  {t.listings.importSelectAll}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setTicked(filtered.map((r) => r.row), false)}
                  disabled={busy}
                >
                  {t.listings.importSelectNone}
                </Button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto rounded border border-border">
              <div
                className="sticky top-0 z-10 hidden grid-cols-[2rem_3rem_minmax(0,1fr)_8.5rem_6.5rem_9rem] gap-3 border-b border-border bg-muted px-3 py-2 text-xs font-semibold text-muted-foreground md:grid"
                aria-hidden="true"
              >
                <span />
                <span />
                <span>{t.listings.importColItem}</span>
                <span>{t.listings.importColPrice}</span>
                <span>{t.listings.importColStock}</span>
                <span>{t.listings.importColVerdict}</span>
              </div>

              {shown.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{t.listings.importNoRowsMatch}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {shown.map((row) => {
                    const ticked = !unticked.has(row.row);
                    const price = priceText(row);
                    const stock = stockText(row);
                    const priceInvalid = ticked && parsePrice(price) === null;
                    const stockInvalid = ticked && parseStock(stock) === null;
                    return (
                      <li
                        key={row.row}
                        className={cn(
                          "grid grid-cols-[2rem_3rem_minmax(0,1fr)] gap-x-3 gap-y-2 px-3 py-3 md:grid-cols-[2rem_3rem_minmax(0,1fr)_8.5rem_6.5rem_9rem] md:items-center",
                          !ticked && "bg-muted/50 opacity-60",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="size-4 cursor-pointer accent-primary md:self-center"
                          checked={ticked}
                          disabled={busy}
                          onChange={(e) => setTicked([row.row], e.target.checked)}
                          aria-label={interpolate(t.listings.importIncludeLabel, { name: row.item_name })}
                        />
                        <ItemThumb images={row.images} className="size-12" />
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <bdi className="truncate font-medium" title={row.item_name}>
                            {row.item_name}
                          </bdi>
                          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                            {row.change === "NEW" ? (
                              <span className="font-medium text-success">{t.listings.importChangeNew}</span>
                            ) : row.change === "UPDATE" ? (
                              <span className="flex items-center gap-1">
                                {t.listings.importNow}
                                {row.current_price !== null && row.current_price !== undefined ? (
                                  <Money amount={row.current_price} />
                                ) : null}
                                {row.current_stock !== null && row.current_stock !== undefined ? (
                                  <span>
                                    ·{" "}
                                    {interpolate(t.listings.importPieces, {
                                      n: formatNumber(row.current_stock, locale),
                                    })}
                                  </span>
                                ) : null}
                              </span>
                            ) : null}
                          </span>
                          {hasError(row) && !stale.has(row.row) ? (
                            <bdi dir="auto" className="whitespace-normal text-xs text-destructive">
                              {(row.errorCode && t.listings.importErrors[row.errorCode]) || row.error}
                            </bdi>
                          ) : null}
                        </div>

                        <div className="col-span-2 col-start-2 grid grid-cols-2 gap-2 md:contents">
                          <label className="flex flex-col gap-1 md:block">
                            <span className="text-xs text-muted-foreground md:sr-only">
                              {t.listings.importColPrice}
                            </span>
                            <Input
                              inputMode="decimal"
                              dir="ltr"
                              className="h-9 text-end numeric"
                              value={price}
                              disabled={busy}
                              aria-invalid={priceInvalid || undefined}
                              aria-label={interpolate(t.listings.importPriceLabel, { name: row.item_name })}
                              onChange={(e) => edit(row, "price", e.target.value)}
                            />
                          </label>
                          <label className="flex flex-col gap-1 md:block">
                            <span className="text-xs text-muted-foreground md:sr-only">
                              {t.listings.importColStock}
                            </span>
                            <Input
                              inputMode="numeric"
                              dir="ltr"
                              className="h-9 text-end numeric"
                              value={stock}
                              disabled={busy}
                              aria-invalid={stockInvalid || undefined}
                              aria-label={interpolate(t.listings.importStockLabel, { name: row.item_name })}
                              onChange={(e) => edit(row, "stock", e.target.value)}
                            />
                          </label>
                        </div>

                        <div className="col-span-2 col-start-2 flex flex-wrap items-center gap-2 md:col-span-1 md:col-start-auto md:flex-col md:items-start md:gap-0.5">
                          {verdictBadge(row)}
                          {deviation(row)}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {filtered.length > visible ? (
                <div className="border-t border-border p-2 text-center">
                  <Button size="sm" variant="ghost" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                    {interpolate(t.listings.importShowMore, {
                      n: formatNumber(Math.min(PAGE_SIZE, filtered.length - visible), locale),
                    })}
                  </Button>
                </div>
              ) : null}
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={applying}>
            {t.listings.importPreviewCancel}
          </Button>
          <Button
            onClick={handleApply}
            disabled={busy || selected.length === 0 || invalidSelected.length > 0}
          >
            {applying ? <ButtonLoading /> : null}
            {applyLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
