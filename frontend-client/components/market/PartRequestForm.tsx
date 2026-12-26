"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { offerRequestHref } from "@/lib/services/offer-request";
import { Camera, ChevronDown, Loader2, Minus, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet } from "@/components/v2/Sheet";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";
import { ContactHint } from "./ContactHint";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import { trackEvent } from "@/lib/analytics/track";
import { apiClient } from "@/lib/api/client";
import { assetUrl } from "@/lib/used/asset";
import { compressImage } from "@/lib/market/compress";
import { useAuthStore } from "@/lib/store/auth.store";
import type { Category } from "@/lib/types";
import { CountryRegionPicker, type PlaceValue } from "./CountryRegionPicker";
import { PhoneOtpLogin } from "./PhoneOtpLogin";
import { VoiceNoteRecorder } from "./VoiceNoteRecorder";
import { apiError, useMarket } from "./shared";
import { QuoteLinesEditor, type DraftLine } from "./QuoteLinesEditor";
import { MarketFilePicker } from "./MarketFiles";
import { MAX_REQUEST_FILES, type MarketFileRef } from "@/lib/market/types";
import { buildRequestLines, validTitle } from "@/lib/market/request-lines";
import { readItemPrefill, type ItemPrefill } from "@/lib/market/item-request";
import { readFaultPrefill } from "@/lib/fault-codes/request";
import { trimmedSrc } from "@/lib/media/trimmed";
import { useV11 } from "@/lib/i18n/v11";
import { CatalogCard } from "./CatalogCard";
import { LineControls } from "./LineControls";
import { WhatsAppAsk } from "./WhatsAppAsk";
import { WaitlistCard } from "@/components/pilot/WaitlistCard";
import { pilotRefusal } from "@/lib/pilot";

const MAX_IMAGES = 6;
const DRAFT_KEY = "montra.market.draft";

interface Draft {
  title: string;
  description: string;
  brand: string;
  categoryId: string;
  quantity: number;
  horsepower: string;
  speed: string;
  agentOnly: boolean;
  withInstallation: boolean;
  images: string[];
  /** Extra items: with any, the request is sent as a multi-line quote request. */
  lines: DraftLine[];
  files: MarketFileRef[];
  /** «أقبل قطعًا مستعملة» (COMPLETE-MARKET). */
  acceptUsed: boolean;
  /**
   * v11 decision 4: the catalog item this request is for. Its name and photo
   * are shown locked (catalogName / catalogImage) and the server takes them
   * from the catalog; `images` are then the customer's extra photos.
   */
  storeItemId: string;
  catalogName: string;
  catalogImage: string | null;
  /** The customer's note on a catalog-linked request (size, model, spec). */
  customerNote: string;
}

const EMPTY: Draft = {
  title: "",
  description: "",
  brand: "",
  categoryId: "",
  quantity: 1,
  horsepower: "",
  speed: "",
  agentOnly: false,
  withInstallation: false,
  images: [],
  lines: [],
  files: [],
  acceptUsed: false,
  storeItemId: "",
  catalogName: "",
  catalogImage: null,
  customerNote: "",
};

/**
 * A store item's link: its identity is locked (v11 decision 4). The name and photo are shown as a catalog card (not an
 * editable title, not the customer's gallery); the server takes them from the catalog by storeItemId.
 */
const linkedDraft = (pre: ItemPrefill): Draft => ({
  ...EMPTY,
  storeItemId: pre.storeItemId,
  catalogName: pre.title,
  catalogImage: pre.photo,
  title: pre.title,
  categoryId: pre.categoryId,
  quantity: pre.quantity,
});

/** The store item this address asks for, if it names one. */
const linkedPrefill = (q: URLSearchParams | null): ItemPrefill | null => {
  const pre = q?.get("from") === "item" ? readItemPrefill(new URLSearchParams(q)) : null;
  return pre?.storeItemId ? pre : null;
};

/**
 * "Ask for any part": photos, a voice note or a few words, and where it is
 * delivered. Interested traders in that country are notified and answer with
 * prices. From a product, that product comes first and is enough to send.
 * Sign-in (WhatsApp code) is asked only at submit; the draft survives it and
 * the request then goes out by itself.
 */
export function PartRequestForm({ compact = false, sticky = false }: { compact?: boolean; sticky?: boolean }) {
  const { name } = useMarket();
  const c = useV2();
  const v11 = useV11();
  const [placeName, setPlaceName] = useState("");
  const [active, setActive] = useState(0);
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  // From the first paint: a visitor who chose a product never sees «صوّر القطعة» before it.
  const search = useSearchParams();
  const [d, setD] = useState<Draft>(() => {
    const pre = linkedPrefill(search);
    return pre ? linkedDraft(pre) : EMPTY;
  });
  const [place, setPlace] = useState<PlaceValue>({ countryCode: "", regionId: "", city: "" });
  const [voice, setVoice] = useState<Blob | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [uploading, setUploading] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);
  /** «أرسل» was pressed before signing in: the request goes out by itself after it, as in the app. */
  const sendAfterSignIn = useRef(false);
  const askSignIn = (toSend = false) => {
    sendAfterSignIn.current = toSend;
    if (toSend) trackEvent(CONVERSION_EVENTS.requestSignIn, { lead_type: "part" });
    setNeedLogin(true);
  };
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiClient.getCategories().then((c: Category[]) => setCategories(Array.isArray(c) ? c : [])).catch(() => undefined);
    try {
      const saved = sessionStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        setD({ ...EMPTY, ...parsed, lines: Array.isArray(parsed.lines) ? parsed.lines : [], files: Array.isArray(parsed.files) ? parsed.files : [] });
      }
    } catch {
      /* no draft */
    }
    // From a store item («اطلب عرض سعر»):
    // /market?from=item&storeItemId=…&title=…&categoryId=…&quantity=…&photo=… starts a
    // request for that catalog item (lib/market/item-request). The delivery place stays the
    // picker's default (the account's country, else the last one used).
    try {
      const q = new URLSearchParams(window.location.search);
      const pre = readItemPrefill(q);
      // From a fault-code page («اطلب القطعة»): part, board brand, category and a
      // note naming the model and code; all editable (lib/fault-codes/request).
      const fault = readFaultPrefill(q);
      if (fault) {
        setD({ ...EMPTY, title: fault.title, brand: fault.brand, categoryId: fault.categoryId, description: fault.description });
      } else if (pre && q.get("from") === "item" && pre.storeItemId) {
        const storeItemId = pre.storeItemId;
        setD(linkedDraft(pre));
        trackEvent(CONVERSION_EVENTS.requestStart, { lead_type: "part", item_id: storeItemId });
        apiClient
          .getItem(storeItemId)
          .then((it: { id?: string; name?: string; nameAr?: string | null; images?: string[] | null; category?: { id: string } | null }) => {
            if (it?.id !== storeItemId) return;
            const nm = (it.nameAr || it.name || "").trim();
            setD((x) =>
              x.storeItemId === storeItemId
                ? {
                    ...x,
                    catalogName: nm || x.catalogName,
                    title: nm || x.title,
                    catalogImage: it.images?.[0] ?? x.catalogImage,
                    categoryId: it.category?.id ?? x.categoryId,
                  }
                : x,
            );
          })
          .catch(() => undefined);
      } else if (pre && q.get("from") === "item") {
        // A link from before v11 (no catalog id): the old prefill.
        setD({
          ...EMPTY,
          title: pre.title,
          brand: pre.brand,
          categoryId: pre.categoryId,
          quantity: pre.quantity,
          images: pre.photo ? [pre.photo] : [],
        });
      } else if (pre) {
        // Older links: name (and brand) only, merged into the saved draft.
        setD((x) => ({ ...x, title: pre.title, brand: pre.brand || x.brand }));
      }
    } catch {
      /* no query */
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch {
      /* storage unavailable */
    }
  }, [d]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  // Request photos are private since the security audit of 2026-12-07: the
  // request carries `url`, the page shows the signed link the upload returned.
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const previewOf = (url: string): string | undefined =>
    previews[url] ? assetUrl(previews[url]) : url.includes("/market/files/") ? undefined : url;

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    if (!user) {
      askSignIn();
      return;
    }
    const room = MAX_IMAGES - d.images.length;
    for (const file of Array.from(files).slice(0, room)) {
      setUploading((n) => n + 1);
      try {
        const { url, signedUrl } = await apiClient.uploadRequestPhoto(await compressImage(file));
        setPreviews((p) => ({ ...p, [url]: signedUrl }));
        setD((x) => ({ ...x, images: [...x.images, url].slice(0, MAX_IMAGES) }));
      } catch (err) {
        toast.error(apiError(err, c.form.uploadPhotoFailed));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  // A photo or a voice note is enough: the name becomes optional (backend: optional title with media).
  const hasMedia = d.images.length > 0 || !!voice;
  const linked = !!d.storeItemId;
  const canSubmit = (linked || d.title.trim().length >= 2 || hasMedia) && !!place.countryCode && uploading === 0;

  /** «احذف»: the customer wants a different part → an empty free request. */
  const unlink = () => {
    setD({ ...EMPTY, quantity: d.quantity, acceptUsed: d.acceptUsed });
    try {
      window.history.replaceState(null, "", "/market");
    } catch {
      /* ignore */
    }
  };

  const [outOfArea, setOutOfArea] = useState<{ message?: string } | null>(null);

  const submit = async (signedIn = !!user) => {
    if (!signedIn) {
      askSignIn(true);
      return;
    }
    setSubmitting(true);
    // The API wants at least 2 characters; a shorter name is dropped (media carries the request).
    const title = validTitle(d.title);
    try {
      let voiceNoteUrl: string | undefined;
      if (voice) {
        const ext = voice.type.includes("mp4") ? "m4a" : voice.type.includes("ogg") ? "ogg" : "webm";
        voiceNoteUrl = (await apiClient.uploadRequestVoice(voice, `voice.${ext}`)).url;
      }
      const hp = Number(d.horsepower);
      const lines = buildRequestLines(d);
      const note = d.customerNote.trim();
      const created = await apiClient.createPartRequest({
        // v11: the catalog link (the server locks title, description, category and photos).
        ...(linked ? { storeItemId: d.storeItemId, ...(note ? { customerNote: note.slice(0, 1000) } : {}) } : {}),
        ...(lines ? { lines } : {}),
        ...(d.files.length ? { attachments: d.files.map((f) => f.url) } : {}),
        ...(title ? { title } : {}),
        description: linked ? undefined : d.description.trim() || undefined,
        images: d.images.length ? d.images : undefined,
        voiceNoteUrl,
        categoryId: d.categoryId || undefined,
        brand: linked ? undefined : d.brand.trim() || undefined,
        quantity: d.quantity > 0 ? d.quantity : 1,
        specs: {
          ...(Number.isFinite(hp) && hp > 0 ? { horsepower: hp } : {}),
          ...(d.speed.trim() ? { speed: d.speed.trim() } : {}),
          ...(d.agentOnly ? { agentOnly: true } : {}),
          // «مع التركيب» is no longer asked (owner 2026-12-06): installation is a technician request.
        },
        countryCode: place.countryCode,
        regionId: place.regionId || undefined,
        city: place.city.trim() || undefined,
        ...(d.acceptUsed ? { acceptUsed: true } : {}),
      });
      try {
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      toast.success(c.market.sent(Number(created.tradersNotified) || 0));
      router.push(`/market/requests/${created.id}?sent=${Math.max(0, Number(created.tradersNotified) || 0)}`);
    } catch (err) {
      // A prefilled store photo the API does not take as ours: drop it so the next send goes through.
      const refused = (err as { response?: { data?: { code?: string; urls?: unknown } } })?.response?.data;
      if (refused?.code === "MEDIA_NOT_ALLOWED" && Array.isArray(refused.urls)) {
        const bad = new Set(refused.urls as string[]);
        setD((x) => ({ ...x, images: x.images.filter((u) => !bad.has(u)) }));
      }
      const pilot = pilotRefusal(err);
      if (pilot?.code === "PILOT_OUT_OF_AREA") {
        setOutOfArea({ message: pilot.message });
        return;
      }
      toast.error(apiError(err, c.market.sendFailed));
    } finally {
      setSubmitting(false);
    }
  };

  const chip = (on: boolean, label: string, onClick: () => void, role: "radio" | "switch" = "switch") => (
    <button
      type="button"
      role={role}
      aria-checked={on}
      onClick={onClick}
      className={cn(
        "focus-ring press flex h-11 items-center rounded-md border-[1.5px] px-4 text-[13px] font-semibold",
        on ? "border-ink bg-ink text-ink-foreground" : "border-border-strong bg-card text-foreground hover:border-action/50",
      )}
    >
      {label}
    </button>
  );

  const label = "flex flex-col gap-2 text-[13px] font-semibold";
  const control = "focus-ring h-12 w-full rounded-md border-[1.5px] border-input bg-card px-3 text-[15px] font-normal";
  const isPro = !!(user?.proType && user?.proVerifiedAt);
  const whyDisabled = canSubmit
    ? null
    : uploading > 0
      ? c.market.needUploadWait
      : !place.countryCode
        ? c.market.needPlace
        : c.market.needMedia;
  const sendLabel = placeName ? c.market.sendTo(placeName) : c.market.sendGeneric;
  const coverUrl = d.images[active] ?? d.images[0];
  const cover = coverUrl ? previewOf(coverUrl) : undefined;

  return (
    <>
    {outOfArea ? (
      <WaitlistCard
        countryCode={place.countryCode}
        regionId={place.regionId || null}
        city={place.city.trim() || null}
        section="market"
        phone={(user as { phone?: string | null } | null)?.phone ?? null}
        message={outOfArea.message}
      />
    ) : null}
    <form
      data-v2
      className="flex flex-1 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit && !submitting) void submit();
      }}
    >
      {linked ? (
        // The part is chosen already: it comes first, and it is enough. Photos, a voice note and the rest only add to it.
        <>
          <section className="flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1" data-testid="catalog-card">
            <CatalogCard
              name={d.catalogName || d.title}
              image={d.catalogImage}
              action={
                <button
                  type="button"
                  onClick={unlink}
                  className="focus-ring -me-2 -mt-2 inline-flex h-11 shrink-0 items-center rounded-md px-3 text-[13px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {v11.batch.change}
                </button>
              }
            />
            <LineControls
              id="pr"
              condition={d.acceptUsed ? "ANY" : "NEW"}
              quantity={d.quantity}
              note={d.customerNote}
              images={d.images}
              previews={previews}
              uploading={uploading > 0}
              maxPhotos={MAX_IMAGES}
              maxQuantity={10000}
              onCondition={(condition) => set("acceptUsed", condition === "ANY")}
              onQuantity={(quantity) => set("quantity", quantity)}
              onNote={(note) => set("customerNote", note)}
              onAddPhotos={(files) => void addFiles(files)}
              onRemovePhoto={(url) => set("images", d.images.filter((x) => x !== url))}
            />
          </section>
          <VoiceNoteRecorder value={voice} onChange={setVoice} />
        </>
      ) : (
        <>
          {/* Photo hero (T-Request): the fastest way to say what you need. */}
          <div className="relative flex h-[250px] items-center justify-center overflow-hidden rounded-xl bg-ink-2 text-white">
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover} alt={c.market.photos} className="v2-fade size-full object-contain" />
            ) : (
              <>
                <span aria-hidden className="absolute inset-4 rounded-md border-2 border-dashed border-white/35" />
                <div className="relative flex flex-col items-center gap-3 px-6 pb-16 text-center">
                  <Camera aria-hidden className="size-9 text-on-ink-muted" strokeWidth={1.5} />
                  <span className="text-[15px] font-semibold">{c.market.photoHint}</span>
                  <span className="text-[13px] text-on-ink-muted">{c.market.photoHintSub}</span>
                </div>
              </>
            )}
            <div className="absolute inset-x-5 bottom-5 flex items-center gap-2 overflow-x-auto">
              {d.images.map((src, i) => (
                <span key={src} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    aria-label={`${c.market.photos} ${i + 1}`}
                    aria-pressed={i === active}
                    className={cn("focus-ring block size-14 overflow-hidden rounded-sm bg-ink-3", i === active && "ring-2 ring-signal")}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {previewOf(src) ? <img src={src.startsWith("/") ? trimmedSrc(previewOf(src)!) : previewOf(src)} alt="" className="size-full object-cover" /> : <Camera aria-hidden className="m-auto size-5 text-on-ink-muted" />}
                  </button>
                  <button
                    type="button"
                    aria-label={c.market.removePhoto}
                    onClick={() => {
                      set("images", d.images.filter((x) => x !== src));
                      setActive(0);
                    }}
                    className="focus-ring absolute -end-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-card text-foreground shadow-2 after:absolute after:-inset-2.5"
                  >
                    <X aria-hidden className="size-3.5" strokeWidth={2} />
                  </button>
                </span>
              ))}
              {uploading > 0 && (
                <span role="status" aria-label={c.market.uploadingPhoto} className="grid size-14 shrink-0 place-items-center rounded-sm bg-ink-3">
                  <Loader2 aria-hidden className="size-5 animate-spin" />
                </span>
              )}
              {d.images.length < MAX_IMAGES && (
                <>
                  <button
                    type="button"
                    onClick={() => cameraInput.current?.click()}
                    aria-label={c.market.camera}
                    className="focus-ring press grid size-14 shrink-0 place-items-center rounded-sm border-[1.5px] border-white/70 bg-white/10 text-white"
                  >
                    <Camera aria-hidden className="size-6" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    aria-label={c.market.addPhoto}
                    className="focus-ring press grid size-14 shrink-0 place-items-center rounded-sm border-[1.5px] border-dashed border-on-ink-faint text-white"
                  >
                    <Plus aria-hidden className="size-6" strokeWidth={1.75} />
                  </button>
                </>
              )}
            </div>
            <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void addFiles(e.target.files)} />
            <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => void addFiles(e.target.files)} />
          </div>

          <VoiceNoteRecorder value={voice} onChange={setVoice} />

          <label htmlFor="pr-title" className={label}>
            <span>
              {c.market.partName}{" "}
              <span className="font-normal text-muted-foreground">{hasMedia ? c.market.partNameOptional : ""}</span>
            </span>
            <Input
              id="pr-title"
              maxLength={200}
              placeholder={c.market.partPlaceholder}
              value={d.title}
              onChange={(e) => set("title", e.target.value)}
              className="font-normal"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <span role="radiogroup" aria-label={c.market.acceptUsed} className="contents">
              {chip(!d.acceptUsed, c.market.newOnly, () => set("acceptUsed", false), "radio")}
              {chip(d.acceptUsed, c.market.acceptUsed, () => set("acceptUsed", true), "radio")}
            </span>
            <span className="flex h-11 items-center rounded-md border-[1.5px] border-border-strong bg-card text-[13px] font-semibold">
              <button
                type="button"
                aria-label={c.market.less}
                disabled={d.quantity <= 1}
                onClick={() => set("quantity", Math.max(1, d.quantity - 1))}
                className="focus-ring grid h-full w-11 place-items-center rounded-md disabled:opacity-40"
              >
                <Minus aria-hidden className="size-4" strokeWidth={2} />
              </button>
              <span aria-live="polite" className="px-1 tabular">
                {c.market.quantity(d.quantity)}
              </span>
              <button
                type="button"
                aria-label={c.market.more}
                disabled={d.quantity >= 10000}
                onClick={() => set("quantity", Math.min(10000, d.quantity + 1))}
                className="focus-ring grid h-full w-11 place-items-center rounded-md disabled:opacity-40"
              >
                <Plus aria-hidden className="size-4" strokeWidth={2} />
              </button>
            </span>
          </div>
        </>
      )}
      {d.acceptUsed && (
        <p className="m-0 text-[13px] text-muted-foreground">
          {c.form.usedHint}
        </p>
      )}

      {/* Everything else stays one tap away, and the delivery place is in here (pre-selected). */}
      <details className="group rounded-lg bg-card shadow-1 [&_summary::-webkit-details-marker]:hidden">
        <summary className="focus-ring flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 text-[15px] font-semibold">
          <span className="flex min-w-0 flex-col">
            {c.market.details}
            {placeName ? (
              <span className="truncate text-[13px] font-normal text-muted-foreground">
                {c.market.deliverTo}: {placeName}
              </span>
            ) : null}
          </span>
          <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" strokeWidth={1.75} />
        </summary>
        <div className="flex flex-col gap-4 border-t border-divider p-4">
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold">{c.market.deliverTo}</span>
            <CountryRegionPicker value={place} onChange={setPlace} defaultCountry={user?.countryCode} onPlaceName={setPlaceName} />
          </div>

          {!compact && !linked && (
            <label className={label}>
              {c.form.moreDetails}
              <Textarea id="pr-desc" rows={3} maxLength={4000} value={d.description} onChange={(e) => set("description", e.target.value)} className="font-normal" />
              <ContactHint text={d.description} side="customer" />
            </label>
          )}

          <div className="flex flex-wrap gap-2">
            {chip(d.agentOnly, c.market.agentOnly, () => set("agentOnly", !d.agentOnly))}
          </div>
          <Link
            href={offerRequestHref("installation")}
            className="focus-ring inline-flex min-h-11 items-center self-start text-sm font-semibold text-action-text hover:underline"
          >
            {c.market.needInstall}
          </Link>

          {/* A catalog-linked request takes its category and brand from the catalog. */}
          {!linked && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={cn(label, "sm:col-span-2")}>
              {c.form.category}
              <select className={control} value={d.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                {/* Without a category the request reaches a limited number of top traders (server cap). */}
                <option value="">{c.form.categoryAny}</option>
                {categories.map((cat) =>
                  cat.children?.length ? (
                    <optgroup key={cat.id} label={name({ nameAr: cat.nameAr, nameEn: cat.name })}>
                      <option value={cat.id}>{name({ nameAr: cat.nameAr, nameEn: cat.name })}</option>
                      {cat.children.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          {name({ nameAr: ch.nameAr, nameEn: ch.name })}
                        </option>
                      ))}
                    </optgroup>
                  ) : (
                    <option key={cat.id} value={cat.id}>
                      {name({ nameAr: cat.nameAr, nameEn: cat.name })}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className={label}>
              {c.market.brand}
              <Input maxLength={100} value={d.brand} onChange={(e) => set("brand", e.target.value)} className="font-normal" />
            </label>
            {!compact && (
              <>
                <label className={label}>
                  {c.form.power}
                  <Input inputMode="decimal" dir="ltr" value={d.horsepower} onChange={(e) => set("horsepower", e.target.value)} className="font-normal" />
                </label>
                <label className={label}>
                  {c.form.speed}
                  <Input maxLength={40} dir="ltr" placeholder="1 m/s" value={d.speed} onChange={(e) => set("speed", e.target.value)} className="font-normal" />
                </label>
              </>
            )}
          </div>
          )}

          {!compact && !linked && <QuoteLinesEditor lines={d.lines} onChange={(lines) => set("lines", lines)} />}

          {!compact && (
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold">{c.form.files}</span>
              <MarketFilePicker
                files={d.files}
                onChange={(files) => set("files", files)}
                max={MAX_REQUEST_FILES}
                onNeedLogin={() => {
                  if (user) return false;
                  askSignIn();
                  return true;
                }}
              />
            </div>
          )}
        </div>
      </details>

      <div
        className={cn(
          "mt-auto flex flex-col gap-2 pt-2",
          sticky && "max-lg:sticky max-lg:bottom-0 max-lg:-mx-4 max-lg:border-t max-lg:border-border max-lg:bg-card max-lg:px-4 max-lg:pb-[max(16px,env(safe-area-inset-bottom))] max-lg:pt-3",
        )}
      >
        <button
          type="submit"
          disabled={!canSubmit || submitting}
          aria-busy={submitting}
          aria-describedby={whyDisabled ? "pr-why-disabled" : undefined}
          className="focus-ring press flex h-[52px] w-full items-center justify-center gap-2 rounded-md bg-action px-4 text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-50"
        >
          {submitting && <Loader2 aria-hidden className="size-5 animate-spin" />}
          <span className="truncate">{sendLabel}</span>
        </button>
        {whyDisabled ? (
          <p id="pr-why-disabled" className="m-0 text-center text-[13px] text-muted-foreground">
            {whyDisabled}
          </p>
        ) : null}
        <p className="m-0 text-center text-[13px] text-muted-foreground">{isPro ? c.market.proLine : c.market.freeLine}</p>
        {/* A guest who would rather write than sign in: the same request, ready in WhatsApp. */}
        {user ? null : <WhatsAppAsk look="button" parts={[{ name: d.catalogName || d.title, quantity: d.quantity, itemId: linked ? d.storeItemId : undefined }]} />}
      </div>
    </form>

      {/* Outside the <form>: the sheet portals out of the DOM, but React still
          bubbles its submit events through the component tree. */}
      <Sheet open={needLogin} onOpenChange={setNeedLogin} title={c.market.signInToSend} hideTitle closeLabel={c.nav.close}>
        <PhoneOtpLogin
          embedded
          onSuccess={() => {
            setNeedLogin(false);
            // What they came to do is to send it: no second press.
            if (sendAfterSignIn.current) {
              sendAfterSignIn.current = false;
              void submit(true);
            } else toast.success(c.market.signedIn);
          }}
        />
      </Sheet>
    </>
  );
}

