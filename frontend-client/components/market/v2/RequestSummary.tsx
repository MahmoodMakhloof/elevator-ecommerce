"use client";

/**
 * The request itself: what was asked (photos, voice, text, specs, lines,
 * files), where it stands, and what the customer can still do with it (share,
 * edit, extend, repost, close, cancel). Secondary actions only: the primary
 * action of the screen lives with the offers.
 *   desktop aside  one card: the photo first, then the title, the stage as a
 *                  thin line, «وجدت ما أحتاجه», and the rest as quiet links;
 *   phone          the «تفاصيل الطلب» disclosure (title and floors are in its header).
 */
import { CalendarPlus, Pencil, RefreshCw, Share2, XCircle, CheckCircle2 } from "lucide-react";
import { MarketFileList } from "@/components/market/MarketFiles";
import { RequestLinesTable } from "@/components/market/QuoteLines";
import { Img } from "@/components/v2/Img";
import { StageLine } from "@/components/v2/StageLine";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { useV2 } from "@/lib/i18n/v2";
import type { PartRequestDetail } from "@/lib/market/types";
import { assetUrl } from "@/lib/used/asset";
import Link from "next/link";
import { useV11 } from "@/lib/i18n/v11";
import { cn } from "@/lib/utils";
import { CatalogChip } from "@/components/market/CatalogCard";

export function RequestSummary({
  req,
  floor,
  meta,
  busy,
  showHeading,
  onShare,
  onEdit,
  onExtend,
  onRepost,
  onClose,
}: {
  req: PartRequestDetail;
  floor: number;
  meta: string;
  busy: boolean;
  showHeading: boolean;
  onShare: () => void;
  onEdit: () => void;
  onExtend: () => void;
  onRepost: () => void;
  onClose: (how: "close" | "cancel") => void;
}) {
  const c = useV2();
  const v11 = useV11();
  const lines = req.lines ?? [];
  const tone = req.status === "OPEN" ? "success" : "neutral";
  const chips = [
    req.brand,
    req.quantity > 1 ? c.market.quantity(req.quantity) : null,
    req.specs?.horsepower ? c.market.hp(req.specs.horsepower) : null,
    req.specs?.speed ?? null,
    req.specs?.agentOnly ? c.market.agentOnly : null,
    req.specs?.withInstallation ? c.market.withInstallation : null,
    req.acceptUsed ? c.market.acceptsUsed : null,
    req.category ? (c.ar ? req.category.nameAr || req.category.name : req.category.name) : null,
  ].filter(Boolean) as string[];

  const secondary =
    "focus-ring press flex min-h-11 items-center justify-center gap-2 rounded-md border-[1.5px] border-border-strong bg-card px-3 text-[13px] font-semibold disabled:opacity-50";
  const quiet = "focus-ring flex min-h-11 items-center justify-center gap-2 rounded-md px-2 text-sm font-medium disabled:opacity-50";

  const images = req.images ?? [];
  const photo = (src: string, i: number, frame: string) => (
    <a key={src} href={src} target="_blank" rel="noreferrer" aria-label={c.market.openPhoto(i + 1, images.length)} className="focus-ring block rounded-sm">
      <Img src={src} frameClassName={frame} className={i === 0 && showHeading ? "object-contain" : undefined} />
    </a>
  );
  // Desktop: the first photo leads the card, the others follow small under it.
  const small = showHeading ? images.slice(1) : images;

  return (
    <div className="flex flex-col gap-4">
      <section className={cn("flex flex-col gap-4 rounded-lg bg-card shadow-1", showHeading ? "p-5" : "p-4")}>
        {showHeading && images.length ? photo(images[0], 0, "h-40 rounded-md bg-card") : null}
        {showHeading && small.length ? <div className="grid grid-cols-4 gap-2">{small.map((src, i) => photo(src, i + 1, "aspect-square rounded-sm"))}</div> : null}
        {showHeading ? (
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-xl font-bold leading-[1.5]">{req.title}</h1>
            <p className="m-0 text-sm leading-relaxed text-muted-foreground tabular">{meta}</p>
            {/* An open request says where it stands below; any other status is said here. */}
            {req.status !== "OPEN" ? (
              <StatusBadge tone="neutral" className="self-start">
                {c.market.status[req.status]}
              </StatusBadge>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="m-0 text-[13px] text-muted-foreground tabular">{meta}</p>
            <StatusBadge tone={tone}>{c.market.status[req.status]}</StatusBadge>
          </div>
        )}

        {!showHeading && small.length ? <div className="grid grid-cols-4 gap-2">{small.map((src, i) => photo(src, i, "aspect-square rounded-sm"))}</div> : null}
        {req.voiceNoteUrl ? <audio controls src={assetUrl(req.voiceNoteUrl)} className="h-11 w-full" /> : null}
        {req.description ? <p className="m-0 whitespace-pre-line text-sm leading-[1.7]">{req.description}</p> : null}
        {/* v11: the catalog link and the customer's own note on a catalog-linked request. */}
        {req.storeItemId ? <CatalogChip className="self-start" /> : null}
        {req.customerNote ? (
          <p className="m-0 whitespace-pre-line text-sm leading-[1.7]">
            <span className="font-semibold">{v11.list.yourNote}: </span>
            {req.customerNote}
          </p>
        ) : null}
        {req.batchId && (req.batchSize ?? 1) > 1 ? (
          <Link
            href={`/market/batches/${encodeURIComponent(req.batchId)}`}
            className="focus-ring flex min-h-11 items-center justify-between gap-2 rounded-md bg-action-soft px-3 text-[13px] font-semibold text-action-text"
          >
            <span>{v11.list.inBatch(req.batchSize ?? 2)}</span>
            <span className="underline underline-offset-2">{v11.list.viewBatch}</span>
          </Link>
        ) : null}
        {chips.length ? (
          <div className="flex flex-wrap gap-2">
            {chips.map((x) => (
              <StatusBadge key={x} tone="neutral">
                {x}
              </StatusBadge>
            ))}
          </div>
        ) : null}
        {lines.length > 1 ? (
          <div className="overflow-x-auto">
            <RequestLinesTable lines={lines} />
          </div>
        ) : null}
        {req.attachments?.length ? <MarketFileList files={req.attachments} /> : null}

        {showHeading ? (
          <>
            <StageLine current={floor} className="border-t border-divider pt-4" />
            <div className="flex flex-col gap-2">
              {req.status === "OPEN" ? (
                <button type="button" disabled={busy} onClick={() => onClose("close")} className={cn(secondary, "min-h-12 border-border-strong! text-[15px] font-bold")}>
                  <CheckCircle2 aria-hidden className="size-5" strokeWidth={1.75} />
                  {c.market.foundShort}
                </button>
              ) : null}
              <div className={cn("grid gap-2", req.status === "OPEN" && "grid-cols-2")}>
                <button type="button" onClick={onShare} className={cn(quiet, "text-action-text hover:bg-action-soft")}>
                  <Share2 aria-hidden className="size-[18px]" strokeWidth={1.75} />
                  {c.market.share}
                </button>
                {req.status === "OPEN" ? (
                  <button type="button" disabled={busy} onClick={() => onClose("cancel")} className={cn(quiet, "text-destructive hover:bg-destructive-soft")}>
                    {c.market.cancel}
                  </button>
                ) : null}
              </div>
            </div>
          </>
        ) : (
          <button type="button" onClick={onShare} className={secondary}>
            <Share2 aria-hidden className="size-4" strokeWidth={1.75} />
            {c.market.share}
          </button>
        )}
      </section>

      {(req.canEdit || req.canExtend || req.canRepost || (req.status === "OPEN" && !showHeading)) && (
        <section className="flex flex-col gap-2">
          {req.canRepost && (
            <button type="button" disabled={busy} onClick={onRepost} className={secondary}>
              <RefreshCw aria-hidden className="size-4" strokeWidth={1.75} />
              {c.market.repost}
            </button>
          )}
          {req.canEdit && (
            <button type="button" disabled={busy} onClick={onEdit} className={secondary}>
              <Pencil aria-hidden className="size-4" strokeWidth={1.75} />
              {c.market.edit}
            </button>
          )}
          {req.canExtend && (
            <button type="button" disabled={busy} onClick={onExtend} className={secondary}>
              <CalendarPlus aria-hidden className="size-4" strokeWidth={1.75} />
              {req.status === "OPEN" ? c.market.extend : c.market.reopen}
            </button>
          )}
          {req.status === "OPEN" && !showHeading && (
            <div className="grid grid-cols-1 gap-2">
              <button type="button" disabled={busy} onClick={() => onClose("close")} className={secondary}>
                <CheckCircle2 aria-hidden className="size-4" strokeWidth={1.75} />
                {c.market.closeFound}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onClose("cancel")}
                className="focus-ring flex min-h-11 items-center justify-center gap-2 rounded-md text-[13px] font-semibold text-destructive hover:bg-destructive-soft"
              >
                <XCircle aria-hidden className="size-4" strokeWidth={1.75} />
                {c.market.cancel}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
