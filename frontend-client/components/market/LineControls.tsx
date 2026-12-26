"use client";

/** The editable part of one requested part: condition, quantity, note and the customer's own photos. */
import { useRef } from "react";
import { Camera, Loader2, Minus, Plus, X } from "lucide-react";
import { ContactHint } from "@/components/market/ContactHint";
import { Textarea } from "@/components/ui/textarea";
import { useV11 } from "@/lib/i18n/v11";
import { MAX_BATCH_QTY, MAX_LINE_PHOTOS, MAX_NOTE, type QuoteCondition } from "@/lib/quotes/cart-mode";
import { assetUrl } from "@/lib/used/asset";
import { cn } from "@/lib/utils";

export function LineControls({
  id,
  condition,
  quantity,
  note,
  images,
  previews,
  uploading,
  maxPhotos = MAX_LINE_PHOTOS,
  maxQuantity = MAX_BATCH_QTY,
  onCondition,
  onQuantity,
  onNote,
  onAddPhotos,
  onRemovePhoto,
}: {
  id: string;
  condition: QuoteCondition;
  quantity: number;
  note: string;
  images: string[];
  previews: Record<string, string>;
  uploading: boolean;
  maxPhotos?: number;
  maxQuantity?: number;
  onCondition: (c: QuoteCondition) => void;
  onQuantity: (q: number) => void;
  onNote: (n: string) => void;
  onAddPhotos: (files: FileList | null) => void;
  onRemovePhoto: (url: string) => void;
}) {
  const v11 = useV11();
  const input = useRef<HTMLInputElement>(null);
  const chip = (on: boolean, label: string, value: QuoteCondition) => (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={() => onCondition(value)}
      className={cn(
        "focus-ring press flex h-11 items-center whitespace-nowrap rounded-md border-[1.5px] px-3 text-[13px] font-semibold",
        on ? "border-ink bg-ink text-ink-foreground" : "border-border-strong bg-card text-foreground hover:border-action/50",
      )}
    >
      {label}
    </button>
  );
  const preview = (url: string) => (previews[url] ? assetUrl(previews[url]) : url.includes("/market/files/") ? undefined : url);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span role="radiogroup" aria-label={v11.batch.condition} className="contents">
          {chip(condition === "NEW", v11.batch.newOnly, "NEW")}
          {chip(condition === "ANY", v11.batch.newOrUsed, "ANY")}
        </span>
        <span
          role="group"
          aria-label={v11.batch.quantity}
          className="flex h-11 items-center rounded-md border-[1.5px] border-border-strong bg-card text-[15px] font-semibold"
        >
          <button
            type="button"
            aria-label={v11.batch.less}
            disabled={quantity <= 1}
            onClick={() => onQuantity(Math.max(1, quantity - 1))}
            className="focus-ring grid h-full w-11 place-items-center rounded-md disabled:opacity-40"
          >
            <Minus aria-hidden className="size-4" strokeWidth={2} />
          </button>
          <span aria-live="polite" className="min-w-8 px-1 text-center tabular-nums">
            {quantity}
          </span>
          <button
            type="button"
            aria-label={v11.batch.more}
            disabled={quantity >= maxQuantity}
            onClick={() => onQuantity(Math.min(maxQuantity, quantity + 1))}
            className="focus-ring grid h-full w-11 place-items-center rounded-md disabled:opacity-40"
          >
            <Plus aria-hidden className="size-4" strokeWidth={2} />
          </button>
        </span>
      </div>

      <label htmlFor={`note-${id}`} className="flex flex-col gap-2 text-[13px] font-semibold">
        {v11.batch.note}
        <Textarea
          id={`note-${id}`}
          rows={2}
          maxLength={MAX_NOTE}
          placeholder={v11.batch.notePh}
          value={note}
          onChange={(e) => onNote(e.target.value)}
          className="font-normal"
        />
        <ContactHint text={note} side="customer" />
      </label>

      <div className="flex flex-wrap items-center gap-2" aria-label={v11.batch.yourPhotos}>
        {images.map((url) => (
          <span key={url} className="relative">
            <span className="grid size-14 place-items-center overflow-hidden rounded-sm bg-well">
              {preview(url) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview(url)} alt="" className="size-full object-cover" />
              ) : (
                <Camera aria-hidden className="size-5 text-muted-foreground" />
              )}
            </span>
            <button
              type="button"
              aria-label={v11.batch.removePhoto}
              onClick={() => onRemovePhoto(url)}
              className="focus-ring absolute -end-2 -top-2 grid size-6 place-items-center rounded-full bg-card text-foreground shadow-2 after:absolute after:-inset-2.5"
            >
              <X aria-hidden className="size-3.5" strokeWidth={2} />
            </button>
          </span>
        ))}
        {uploading ? (
          <span role="status" aria-label={v11.batch.sending} className="grid size-14 place-items-center rounded-sm bg-well">
            <Loader2 aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
          </span>
        ) : null}
        {images.length < maxPhotos ? (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="focus-ring press flex h-14 items-center gap-2 rounded-sm border-[1.5px] border-dashed border-border-strong px-3 text-[13px] font-semibold text-action-text"
          >
            <Camera aria-hidden className="size-5" strokeWidth={1.75} />
            {v11.batch.addPhotos}
          </button>
        ) : null}
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            onAddPhotos(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
