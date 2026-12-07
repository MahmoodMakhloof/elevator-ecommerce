"use client";

/**
 * The batch quote screen (v11, decisions 2–4): the cart's section B sent as ONE
 * request (POST /market/requests/batch). Each line becomes its own request
 * dispatched to its category's traders; they share a batchId.
 *
 * - Catalog lines: the identity (name, catalog photo, category, link) is
 *   LOCKED and shown as a catalog card. The customer edits quantity,
 *   condition, an optional note and extra photos. A different part = remove
 *   the line and add a free item.
 * - «+ أضف قطعة أخرى» adds a free item: an editable title, photos and a note.
 * - The delivery place and one optional voice note cover the whole request
 *   (the PartRequestForm pieces).
 *
 * After success the sent lines leave the cart and the customer lands on the
 * batch page. Sign-in (WhatsApp code) is asked only at send.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, FileText, Loader2, Minus, Plus, X } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCartStore, type CartItem } from "@/lib/store/cart.store";
import {
  buildBatchItems,
  cleanDetails,
  freeItemValid,
  MAX_BATCH_ITEMS,
  MAX_BATCH_QTY,
  MAX_LINE_PHOTOS,
  MAX_NOTE,
  quoteLines,
  type FreeQuoteItem,
  type QuoteCondition,
} from "@/lib/quotes/cart-mode";
import { compressImage } from "@/lib/market/compress";
import { assetUrl } from "@/lib/used/asset";
import { useV11 } from "@/lib/i18n/v11";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet } from "@/components/v2/Sheet";
import { BackButton } from "@/components/v2/AppBar";
import { OfflineBanner, StateView } from "@/components/v2/StateView";
import { CatalogCard } from "@/components/market/CatalogCard";
import { ContactHint } from "@/components/market/ContactHint";
import { CountryRegionPicker, type PlaceValue } from "@/components/market/CountryRegionPicker";
import { PhoneOtpLogin } from "@/components/market/PhoneOtpLogin";
import { VoiceNoteRecorder } from "@/components/market/VoiceNoteRecorder";
import { apiError, useMarket } from "@/components/market/shared";

const FREE_KEY = "montra.batch.free";

const newFree = (): FreeQuoteItem => ({
  key: `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  title: "",
  note: "",
  images: [],
  quantity: 1,
  condition: "NEW",
});

/** The editable part of one line: condition, quantity, note, extra photos. */
function LineControls({
  id,
  condition,
  quantity,
  note,
  images,
  previews,
  uploading,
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
            disabled={quantity >= MAX_BATCH_QTY}
            onClick={() => onQuantity(Math.min(MAX_BATCH_QTY, quantity + 1))}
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
        {images.length < MAX_LINE_PHOTOS ? (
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

export function BatchQuoteClient() {
  const v11 = useV11();
  const c = useV2();
  const { name: localName } = useMarket();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { items, updateQuantity, updateQuoteDetails, removeItem, removeLines } = useCartStore();
  const [mounted, setMounted] = useState(false);
  const [free, setFree] = useState<FreeQuoteItem[]>([]);
  const [place, setPlace] = useState<PlaceValue>({ countryCode: "", regionId: "", city: "" });
  const [voice, setVoice] = useState<Blob | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [uploadingKey, setUploadingKey] = useState<Record<string, number>>({});
  const [sending, setSending] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = JSON.parse(sessionStorage.getItem(FREE_KEY) || "[]");
      if (Array.isArray(saved)) setFree(saved.filter((f) => f && typeof f.key === "string"));
    } catch {
      /* no draft */
    }
  }, []);
  useEffect(() => {
    if (!mounted) return;
    try {
      sessionStorage.setItem(FREE_KEY, JSON.stringify(free));
    } catch {
      /* storage unavailable */
    }
  }, [free, mounted]);

  const lines = useMemo(() => quoteLines(items), [items]);
  const total = lines.length + free.length;
  const uploading = Object.values(uploadingKey).some((n) => n > 0);
  const freeInvalid = free.some((f) => !freeItemValid(f));
  const overCap = lines.length + free.filter(freeItemValid).length > MAX_BATCH_ITEMS;
  const canSend = total > 0 && !overCap && !freeInvalid && !!place.countryCode && !uploading && !sending;

  const upload = async (key: string, files: FileList | null, room: number, onUrl: (url: string) => void) => {
    if (!files?.length) return;
    if (!user) {
      setNeedLogin(true);
      return;
    }
    for (const file of Array.from(files).slice(0, Math.max(0, room))) {
      setUploadingKey((u) => ({ ...u, [key]: (u[key] ?? 0) + 1 }));
      try {
        const { url, signedUrl } = await apiClient.uploadRequestPhoto(await compressImage(file));
        setPreviews((p) => ({ ...p, [url]: signedUrl }));
        onUrl(url);
      } catch (err) {
        toast.error(apiError(err, v11.batch.uploadFailed));
      } finally {
        setUploadingKey((u) => ({ ...u, [key]: (u[key] ?? 1) - 1 }));
      }
    }
  };

  const setFreeItem = (key: string, patch: Partial<FreeQuoteItem>) =>
    setFree((list) => list.map((f) => (f.key === key ? { ...f, ...patch } : f)));

  const send = async () => {
    if (!user) {
      setNeedLogin(true);
      return;
    }
    const body = buildBatchItems(lines, free);
    if (!body) return;
    setSending(true);
    try {
      let voiceNoteUrl: string | undefined;
      if (voice) {
        const ext = voice.type.includes("mp4") ? "m4a" : voice.type.includes("ogg") ? "ogg" : "webm";
        voiceNoteUrl = (await apiClient.uploadRequestVoice(voice, `voice.${ext}`)).url;
      }
      const res = await apiClient.createPartRequestBatch({
        countryCode: place.countryCode,
        ...(place.regionId ? { regionId: place.regionId } : {}),
        ...(place.city.trim() ? { city: place.city.trim() } : {}),
        ...(voiceNoteUrl ? { voiceNoteUrl } : {}),
        source: "WEB",
        items: body,
      });
      // Decision 3: after the batch request succeeds, the B lines leave the cart.
      removeLines(lines.map((l) => l.item.id));
      setFree([]);
      try {
        sessionStorage.removeItem(FREE_KEY);
      } catch {
        /* ignore */
      }
      toast.success(v11.batch.sent);
      router.push(res?.batchId ? `/market/batches/${encodeURIComponent(res.batchId)}` : "/market/requests");
    } catch (err) {
      // A photo the API does not take as ours: drop it so the next send goes through.
      const refused = (err as { response?: { data?: { code?: string; urls?: unknown } } })?.response?.data;
      if (refused?.code === "MEDIA_NOT_ALLOWED" && Array.isArray(refused.urls)) {
        const bad = new Set(refused.urls as string[]);
        lines.forEach((l) => {
          const imgs = l.quote?.images ?? [];
          if (imgs.some((u) => bad.has(u))) updateQuoteDetails(l.item.id, { images: imgs.filter((u) => !bad.has(u)) });
        });
        setFree((list) => list.map((f) => ({ ...f, images: f.images.filter((u) => !bad.has(u)) })));
      }
      toast.error(apiError(err, v11.batch.failed));
    } finally {
      setSending(false);
    }
  };

  const header = (
    <div className="flex flex-col gap-3">
      <div className="-ms-2">
        <BackButton href="/cart" label={v11.batch.back} />
      </div>
      <div>
        <h1 className="m-0 text-[22px] font-bold leading-[1.35] md:text-[26px]">{v11.batch.title}</h1>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{v11.batch.sub}</p>
      </div>
    </div>
  );

  if (!mounted) {
    return (
      <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:py-10" aria-busy="true">
        <div className="skeleton h-8 w-48 rounded-md" />
        {[0, 1].map((i) => (
          <div key={i} className="skeleton h-[220px] rounded-lg" />
        ))}
      </div>
    );
  }

  if (total === 0) {
    return (
      <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:py-10">
        {header}
        <StateView
          icon={<FileText strokeWidth={1.75} />}
          title={v11.batch.emptyTitle}
          body={v11.batch.emptyBody}
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/items" className="focus-ring press flex h-12 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">
                {v11.batch.browse}
              </Link>
              <button
                type="button"
                onClick={() => setFree([newFree()])}
                className="focus-ring press flex h-12 items-center gap-2 rounded-md border-[1.5px] border-action px-5 text-[15px] font-semibold text-action-text"
              >
                <Plus aria-hidden className="size-5" strokeWidth={1.75} />
                {v11.batch.addFree}
              </button>
            </div>
          }
        />
      </div>
    );
  }

  const lineName = (l: CartItem) => (c.ar ? l.item.nameAr || l.item.name : l.item.name) || "";

  return (
    <>
      <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 pb-[calc(96px+var(--bottom-nav-h,0px))] lg:py-10 lg:pb-10">
        {header}
        <OfflineBanner />

        <ol className="m-0 flex list-none flex-col gap-3 p-0" aria-label={v11.cart.pieces(total)}>
          {lines.map((l, i) => {
            const d = cleanDetails(l.quote);
            const nm = lineName(l);
            const category = l.item.category ? localName({ nameAr: l.item.category.nameAr, nameEn: l.item.category.name }) : null;
            return (
              <li
                key={l.item.id}
                data-batch-line={l.item.id}
                className="v2-rise flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1"
                style={{ ["--i" as string]: i }}
              >
                <CatalogCard
                  name={nm}
                  image={l.item.images?.[0]}
                  meta={category}
                  action={
                    <button
                      type="button"
                      onClick={() => removeItem(l.item.id)}
                      aria-label={v11.batch.removeLine(nm)}
                      className="focus-ring -me-2 -mt-2 inline-flex h-11 shrink-0 items-center rounded-md px-3 text-[13px] font-semibold text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
                    >
                      {v11.batch.remove}
                    </button>
                  }
                />
                <LineControls
                  id={l.item.id}
                  condition={d.condition ?? "NEW"}
                  quantity={l.quantity}
                  note={l.quote?.note ?? ""}
                  images={d.images ?? []}
                  previews={previews}
                  uploading={(uploadingKey[l.item.id] ?? 0) > 0}
                  onCondition={(condition) => updateQuoteDetails(l.item.id, { condition })}
                  onQuantity={(q) => updateQuantity(l.item.id, Math.min(MAX_BATCH_QTY, q))}
                  onNote={(note) => updateQuoteDetails(l.item.id, { note })}
                  onAddPhotos={(files) =>
                    void upload(l.item.id, files, MAX_LINE_PHOTOS - (d.images?.length ?? 0), (url) => {
                      const cur = useCartStore.getState().items.find((x) => x.item.id === l.item.id)?.quote?.images ?? [];
                      updateQuoteDetails(l.item.id, { images: [...cur, url] });
                    })
                  }
                  onRemovePhoto={(url) => updateQuoteDetails(l.item.id, { images: (d.images ?? []).filter((u) => u !== url) })}
                />
              </li>
            );
          })}

          {free.map((f) => {
            const valid = freeItemValid(f);
            return (
              <li key={f.key} data-batch-free={f.key} className="v2-rise flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1">
                <div className="flex items-start gap-3">
                  <label htmlFor={`free-${f.key}`} className="flex min-w-0 flex-1 flex-col gap-2 text-[13px] font-semibold">
                    <span className="text-muted-foreground">{v11.batch.freeLabel}</span>
                    {v11.batch.freeTitle}
                    <Input
                      id={`free-${f.key}`}
                      maxLength={200}
                      placeholder={v11.batch.freeTitlePh}
                      value={f.title}
                      onChange={(e) => setFreeItem(f.key, { title: e.target.value })}
                      aria-invalid={!valid}
                      className="font-normal"
                    />
                    {!valid ? <span className="text-[13px] font-normal text-muted-foreground">{v11.batch.freeNeed}</span> : null}
                  </label>
                  <button
                    type="button"
                    onClick={() => setFree((list) => list.filter((x) => x.key !== f.key))}
                    aria-label={v11.batch.removeLine(f.title || v11.batch.freeLabel)}
                    className="focus-ring -me-2 -mt-2 inline-flex h-11 shrink-0 items-center rounded-md px-3 text-[13px] font-semibold text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
                  >
                    {v11.batch.remove}
                  </button>
                </div>
                <LineControls
                  id={f.key}
                  condition={f.condition}
                  quantity={f.quantity}
                  note={f.note}
                  images={f.images}
                  previews={previews}
                  uploading={(uploadingKey[f.key] ?? 0) > 0}
                  onCondition={(condition) => setFreeItem(f.key, { condition })}
                  onQuantity={(quantity) => setFreeItem(f.key, { quantity })}
                  onNote={(note) => setFreeItem(f.key, { note: note.slice(0, MAX_NOTE) })}
                  onAddPhotos={(files) =>
                    void upload(f.key, files, MAX_LINE_PHOTOS - f.images.length, (url) =>
                      setFree((list) => list.map((x) => (x.key === f.key ? { ...x, images: [...x.images, url].slice(0, MAX_LINE_PHOTOS) } : x))),
                    )
                  }
                  onRemovePhoto={(url) => setFreeItem(f.key, { images: f.images.filter((u) => u !== url) })}
                />
              </li>
            );
          })}
        </ol>

        {total < MAX_BATCH_ITEMS ? (
          <button
            type="button"
            onClick={() => setFree((list) => [...list, newFree()])}
            className="focus-ring press flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-border-strong text-[15px] font-semibold text-action-text"
          >
            <Plus aria-hidden className="size-5" strokeWidth={1.75} />
            {v11.batch.addFree}
          </button>
        ) : null}
        {overCap ? <p className="m-0 text-[13px] font-medium text-destructive">{v11.batch.max(MAX_BATCH_ITEMS)}</p> : null}

        <section className="flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1" aria-label={v11.batch.deliverTo}>
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold">{v11.batch.deliverTo}</span>
            <CountryRegionPicker value={place} onChange={setPlace} defaultCountry={user?.countryCode} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold">{v11.batch.voice}</span>
            <VoiceNoteRecorder value={voice} onChange={setVoice} />
          </div>
        </section>

        {/* The one action: sticky on phones, inline on desktop. */}
        <div data-page-bar className="flex flex-col gap-2 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-[var(--bottom-nav-h,0px)] max-lg:z-40 max-lg:border-t max-lg:border-border max-lg:bg-card max-lg:px-4 max-lg:py-3">
          <button
            type="button"
            onClick={() => void send()}
            disabled={!canSend}
            aria-busy={sending}
            className="focus-ring press flex h-[52px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-action px-4 text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-50"
          >
            {sending ? <Loader2 aria-hidden className="size-5 animate-spin motion-reduce:animate-none" /> : null}
            {sending ? v11.batch.sending : user ? v11.batch.send(total) : v11.batch.signIn}
          </button>
          <p className="m-0 text-center text-[13px] text-muted-foreground max-lg:hidden">{v11.batch.free}</p>
        </div>
      </div>

      <Sheet open={needLogin} onOpenChange={setNeedLogin} title={v11.batch.signIn} hideTitle closeLabel={c.nav.close}>
        <PhoneOtpLogin
          embedded
          onSuccess={() => {
            setNeedLogin(false);
            toast.success(v11.batch.signedIn);
          }}
        />
      </Sheet>
    </>
  );
}
