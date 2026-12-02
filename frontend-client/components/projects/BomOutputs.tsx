"use client";

/**
 * The four outputs of the free BOM tool (docs/BOM_TOOL.md), shown under the
 * BOM on /projects/tool (guest) and /projects/[id] (saved):
 *
 * 1. Excel export — free.
 * 2. «اشتري البنود المتوفرة من المتجر» — catalog-matched, priced lines go to
 *    the cart in one action (store countries only); you pay store prices.
 * 3. «اطلب عروض أسعار للبنود» — free: the BOM (or the selected lines, ≤ 30)
 *    opens the open-market request form pre-filled as PART lines.
 * 4. «حوّلها إلى مناقصة» — the tender may carry a creation fee (tenders settings).
 *
 * Plus the «تقديري» total range from the estimate.
 */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { FileSpreadsheet, Gavel, Loader2, MessagesSquare, ShoppingCart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { useCartStore } from "@/lib/store/cart.store";
import { useStoreAvailability } from "@/lib/store/store-availability";
import type { Item } from "@/lib/types";
import {
  MAX_MARKET_LINES,
  formatEstimateRange,
  hasMarketDraft,
  planStoreLines,
  stashMarketDraft,
  toMarketRequest,
  type BomEstimate,
  type OutputLine,
} from "@/lib/projects/bom-tool";

interface Props {
  lines: OutputLine[];
  estimate: BomEstimate | null;
  estimateLoading?: boolean;
  /** Project / list name: the request description. */
  name: string;
  onExportExcel: () => void;
  exporting?: boolean;
  onConvertToTender: () => void;
  disabled?: boolean;
}

export function BomOutputs({ lines, estimate, estimateLoading, name, onExportExcel, exporting, onConvertToTender, disabled }: Props) {
  const { t, locale } = useI18n();
  const b = t.bomTool;
  const router = useRouter();
  const store = useStoreAvailability();
  const [buying, setBuying] = useState(false);
  const [skipped, setSkipped] = useState<Array<{ name: string; reason: string }> | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [picking, setPicking] = useState(false);
  const [addedCount, setAddedCount] = useState(0);

  const plan = useMemo(() => planStoreLines(lines, estimate), [lines, estimate]);
  const chosen = useMemo(() => {
    const picked = lines.filter((l) => selected[l.key]);
    return picked.length ? picked : lines;
  }, [lines, selected]);
  const unitLabel = (u: string) => (b.units as Record<string, string>)[u] ?? u;
  const empty = !lines.length || disabled;

  const buy = async () => {
    if (!store.available) {
      toast.error(b.storeUnavailable);
      return;
    }
    setBuying(true);
    const notAdded: Array<{ name: string; reason: string }> = plan.skipped.map((s) => ({
      name: s.name,
      reason: s.reason === "noMatch" ? b.skipNoMatch : b.skipNoPrice,
    }));
    let added = 0;
    try {
      const { addItem } = useCartStore.getState();
      for (const line of plan.add) {
        try {
          const item = (await apiClient.getItem(line.itemId)) as Item;
          const price = Number(item.finalPrice) || 0;
          if (!(price > 0)) {
            notAdded.push({ name: line.name, reason: b.skipNoPrice });
            continue;
          }
          // No supplierId: the storefront never names a supplier; checkout plans them.
          addItem(item, line.quantity, undefined, price);
          added++;
          if (line.limitedStock) notAdded.push({ name: line.name, reason: b.skipLimitedStock });
        } catch {
          notAdded.push({ name: line.name, reason: b.skipGone });
        }
      }
    } finally {
      setBuying(false);
    }
    setSkipped(notAdded);
    setAddedCount(added);
    if (added) {
      toast.success(b.addedToCart.replace("{count}", String(added)));
    } else {
      toast.error(b.nothingAdded);
    }
  };

  const requestQuotes = () => {
    const prefill = toMarketRequest(chosen, unitLabel);
    if (!prefill) return;
    if (hasMarketDraft() && !window.confirm(b.replaceMarketDraft)) return;
    if (prefill.dropped > 0) toast(b.marketTruncated.replace("{max}", String(MAX_MARKET_LINES)).replace("{count}", String(prefill.dropped)));
    router.push(stashMarketDraft(prefill, b.marketDescription.replace("{name}", name)));
  };

  const summary = estimate?.summary;

  return (
    <div className="space-y-4">
      {/* «تقديري» total */}
      <div className="rounded-md border border-border bg-surface p-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{b.estimateTitle}</span>
          <Badge variant="warning">{b.estimateBadge}</Badge>
        </div>
        {estimateLoading ? (
          <p className="mt-2 flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {b.estimating}
          </p>
        ) : summary && summary.pricedLines > 0 ? (
          <>
            <p className="mt-2 text-xl font-bold tabular-nums" dir="ltr">
              {formatEstimateRange(summary, locale)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {b.estimateCoverage.replace("{priced}", String(summary.pricedLines)).replace("{total}", String(summary.totalLines))}
              {summary.unpricedLines > 0 ? ` ${b.estimateUnpriced.replace("{count}", String(summary.unpricedLines))}` : ""}
            </p>
          </>
        ) : (
          <p className="mt-2 text-muted-foreground">{b.estimateNone}</p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">{b.estimateNote}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <OutputCard
          icon={<FileSpreadsheet className="size-5" />}
          title={b.exportExcel}
          hint={b.outExcelHint}
          badge={<Badge variant="success">{b.free}</Badge>}
        >
          <Button size="sm" variant="outline" onClick={onExportExcel} disabled={empty || exporting}>
            {exporting ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />}
            {exporting ? b.exporting : b.exportExcel}
          </Button>
        </OutputCard>

        <OutputCard
          icon={<ShoppingCart className="size-5" />}
          title={b.buyFromStore}
          hint={store.available ? b.outStoreHint.replace("{count}", String(plan.add.length)) : b.storeUnavailable}
          badge={<Badge variant="info">{b.storePrices}</Badge>}
        >
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={buy} disabled={empty || buying || !plan.add.length || !store.available || estimateLoading}>
              {buying ? <Loader2 className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
              {b.buyFromStore}
            </Button>
            {addedCount > 0 && (
              <Button size="sm" variant="ghost" onClick={() => router.push("/cart")}>
                {b.openCart}
              </Button>
            )}
          </div>
          {skipped && skipped.length > 0 && (
            <div className="mt-3 rounded-md border border-warning/30 bg-warning-soft/40 p-3 text-xs">
              <p className="font-semibold">{b.notAddedTitle}</p>
              <ul className="mt-1 list-disc space-y-0.5 ps-4">
                {skipped.slice(0, 12).map((s, i) => (
                  <li key={i}>
                    {s.name} — <span className="text-muted-foreground">{s.reason}</span>
                  </li>
                ))}
                {skipped.length > 12 && <li>… +{skipped.length - 12}</li>}
              </ul>
              <p className="mt-2 text-muted-foreground">{b.notAddedHint}</p>
            </div>
          )}
        </OutputCard>

        <OutputCard
          icon={<MessagesSquare className="size-5" />}
          title={b.requestQuotes}
          hint={b.outRequestHint.replace("{max}", String(MAX_MARKET_LINES))}
          badge={<Badge variant="success">{b.free}</Badge>}
        >
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={requestQuotes} disabled={empty}>
              <MessagesSquare className="size-4" />
              {Object.values(selected).some(Boolean)
                ? b.requestSelected.replace("{count}", String(chosen.length))
                : b.requestQuotes}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPicking((p) => !p)} disabled={empty}>
              {b.pickLines}
            </Button>
          </div>
          {picking && (
            <div className="mt-3 max-h-56 space-y-1 overflow-y-auto rounded-md border border-border p-2 text-xs">
              {lines.map((l) => (
                <label key={l.key} className="flex cursor-pointer items-center gap-2 py-0.5">
                  <input
                    type="checkbox"
                    checked={!!selected[l.key]}
                    onChange={(e) => setSelected((s) => ({ ...s, [l.key]: e.target.checked }))}
                  />
                  <span className="truncate">
                    {l.name} × {l.quantity}
                  </span>
                </label>
              ))}
            </div>
          )}
        </OutputCard>

        <OutputCard
          icon={<Gavel className="size-5" />}
          title={b.convertToTender}
          hint={b.outTenderHint}
          badge={<Badge variant="warning">{b.mayHaveFee}</Badge>}
        >
          <Button size="sm" variant="electric" onClick={onConvertToTender} disabled={empty}>
            <Gavel className="size-4" />
            {b.convertToTender}
          </Button>
        </OutputCard>
      </div>
    </div>
  );
}

function OutputCard({ icon, title, hint, badge, children }: { icon: React.ReactNode; title: string; hint: string; badge: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-4">
      <div className="flex items-center gap-2">
        <span className="text-electric">{icon}</span>
        <span className="font-semibold">{title}</span>
        <span className="ms-auto">{badge}</span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
      <div className="mt-auto pt-1">{children}</div>
    </div>
  );
}
