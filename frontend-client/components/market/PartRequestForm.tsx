"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Loader2, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ContactHint } from "./ContactHint";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { compressImage } from "@/lib/market/compress";
import { useAuthStore } from "@/lib/store/auth.store";
import type { Category } from "@/lib/types";
import { CountryRegionPicker, type PlaceValue } from "./CountryRegionPicker";
import { PhoneOtpLogin } from "./PhoneOtpLogin";
import { VoiceNoteRecorder } from "./VoiceNoteRecorder";
import { apiError, useMarket } from "./shared";
import { QuoteLinesEditor, type DraftLine } from "./QuoteLinesEditor";
import { MarketFilePicker } from "./MarketFiles";
import { MAX_REQUEST_FILES, type MarketFileRef, type RequestLineInput } from "@/lib/market/types";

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
};

/**
 * "Ask for any part": photos, a voice note or a few words, and where it is
 * delivered. Interested traders in that country are notified and answer with
 * prices. Sign-in (WhatsApp code) is asked only at submit, and the draft
 * survives it.
 */
export function PartRequestForm({ compact = false }: { compact?: boolean }) {
  const { L, name } = useMarket();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [d, setD] = useState<Draft>(EMPTY);
  const [place, setPlace] = useState<PlaceValue>({ countryCode: "", regionId: "", city: "" });
  const [voice, setVoice] = useState<Blob | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [uploading, setUploading] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);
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
    // «اطلب عروض أسعار من تجار آخرين» from a store item: /market?title=…&brand=… prefills the request.
    try {
      const q = new URLSearchParams(window.location.search);
      const title = q.get("title")?.trim();
      if (title) setD((x) => ({ ...x, title: title.slice(0, 200), brand: q.get("brand")?.trim().slice(0, 100) || x.brand }));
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

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    if (!user) {
      setNeedLogin(true);
      return;
    }
    const room = MAX_IMAGES - d.images.length;
    for (const file of Array.from(files).slice(0, room)) {
      setUploading((n) => n + 1);
      try {
        const { url } = await apiClient.uploadImage(await compressImage(file));
        setD((x) => ({ ...x, images: [...x.images, url].slice(0, MAX_IMAGES) }));
      } catch (err) {
        toast.error(apiError(err, L("تعذّر رفع الصورة", "Could not upload the photo")));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const canSubmit = d.title.trim().length >= 2 && !!place.countryCode && uploading === 0;

  const submit = async () => {
    if (!user) {
      setNeedLogin(true);
      return;
    }
    setSubmitting(true);
    try {
      let voiceNoteUrl: string | undefined;
      if (voice) {
        const ext = voice.type.includes("mp4") ? "m4a" : voice.type.includes("ogg") ? "ogg" : "webm";
        voiceNoteUrl = (await apiClient.uploadVoiceNote(voice, `voice.${ext}`)).url;
      }
      const hp = Number(d.horsepower);
      // With extra items: the main item (title, brand, quantity, category) is line 1.
      const extra = d.lines.filter((l) => l.name.trim());
      const lines: RequestLineInput[] | undefined = extra.length
        ? [
            {
              kind: "PART",
              name: d.title.trim(),
              quantity: d.quantity > 0 ? d.quantity : 1,
              ...(d.brand.trim() ? { brand: d.brand.trim() } : {}),
              ...(d.categoryId ? { categoryId: d.categoryId } : {}),
            },
            ...extra.map((l) => ({
              kind: l.kind,
              name: l.name.trim(),
              quantity: l.quantity,
              ...(l.unit.trim() ? { unit: l.unit.trim() } : {}),
              ...(l.partNumber.trim() ? { partNumber: l.partNumber.trim() } : {}),
              ...(l.notes.trim() ? { notes: l.notes.trim() } : {}),
            })),
          ]
        : undefined;
      const created = await apiClient.createPartRequest({
        ...(lines ? { lines } : {}),
        ...(d.files.length ? { attachments: d.files.map((f) => f.url) } : {}),
        title: d.title.trim(),
        description: d.description.trim() || undefined,
        images: d.images.length ? d.images : undefined,
        voiceNoteUrl,
        categoryId: d.categoryId || undefined,
        brand: d.brand.trim() || undefined,
        quantity: d.quantity > 0 ? d.quantity : 1,
        specs: {
          ...(Number.isFinite(hp) && hp > 0 ? { horsepower: hp } : {}),
          ...(d.speed.trim() ? { speed: d.speed.trim() } : {}),
          ...(d.agentOnly ? { agentOnly: true } : {}),
          ...(d.withInstallation ? { withInstallation: true } : {}),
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
      toast.success(
        created.tradersNotified > 0
          ? L(`تم إرسال طلبك لـ ${created.tradersNotified} تاجر`, `Sent to ${created.tradersNotified} traders`)
          : L("تم استلام طلبك، وسنوصله للتجار المناسبين", "Request received; we will get it to the right traders"),
      );
      router.push(`/market/requests/${created.id}?sent=${Math.max(0, Number(created.tradersNotified) || 0)}`);
    } catch (err) {
      toast.error(apiError(err, L("تعذّر إرسال الطلب", "Could not send the request")));
    } finally {
      setSubmitting(false);
    }
  };

  const chip = (on: boolean, label: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
        on ? "border-electric bg-electric/10 font-semibold text-electric" : "border-border hover:bg-muted"
      }`}
    >
      {label}
    </button>
  );

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit && !submitting) void submit();
      }}
    >
      {/* Photos first: the fastest way to say what you need */}
      <div className="space-y-2">
        <Label>{L("صور القطعة أو لوحة البيانات", "Photos of the part or its nameplate")}</Label>
        <div className="flex flex-wrap gap-3">
          {d.images.map((src) => (
            <div key={src} className="relative size-20 overflow-hidden rounded-md border">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="size-full object-cover" />
              <button
                type="button"
                aria-label={L("حذف الصورة", "Remove photo")}
                className="absolute end-1 top-1 rounded-full bg-background/90 p-0.5"
                onClick={() => set("images", d.images.filter((x) => x !== src))}
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
          {d.images.length < MAX_IMAGES && (
            <>
              <button
                type="button"
                onClick={() => cameraInput.current?.click()}
                className="flex size-20 flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-electric/50 text-xs font-medium text-electric hover:bg-electric/5"
              >
                <Camera className="size-5" />
                {L("صوّر", "Camera")}
              </button>
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="flex size-20 flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed text-xs text-muted-foreground hover:bg-muted"
              >
                <ImagePlus className="size-5" />
                {L("من الجهاز", "Gallery")}
              </button>
            </>
          )}
          {uploading > 0 && <Loader2 className="size-5 animate-spin self-center text-muted-foreground" />}
        </div>
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void addFiles(e.target.files)} />
        <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => void addFiles(e.target.files)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="pr-title">{L("ما القطعة التي تحتاجها؟", "What part do you need?")}</Label>
        <Input
          id="pr-title"
          required
          maxLength={200}
          placeholder={L("مثال: ماكينة مونتناري 10 حصان", "e.g. Montanari machine 10 HP")}
          value={d.title}
          onChange={(e) => set("title", e.target.value)}
          className="h-11"
        />
      </div>

      <div className="space-y-2">
        <Label>{L("أو اشرحها بصوتك", "Or describe it by voice")}</Label>
        <VoiceNoteRecorder value={voice} onChange={setVoice} />
      </div>

      {!compact && (
        <div className="space-y-2">
          <Label htmlFor="pr-desc">{L("تفاصيل إضافية (اختياري)", "More details (optional)")}</Label>
          <Textarea id="pr-desc" rows={3} maxLength={4000} value={d.description} onChange={(e) => set("description", e.target.value)} />
          <ContactHint text={d.description} side="customer" />
        </div>
      )}

      <div className="space-y-2">
        <Label>{L("اختيارات سريعة", "Quick options")}</Label>
        <div className="flex flex-wrap gap-2">
          {chip(d.agentOnly, L("وكيل فقط", "Authorised agent only"), () => set("agentOnly", !d.agentOnly))}
          {chip(d.withInstallation, L("مع التركيب", "With installation"), () => set("withInstallation", !d.withInstallation))}
          {chip(d.acceptUsed, L("أقبل قطعًا مستعملة", "I accept used parts"), () => set("acceptUsed", !d.acceptUsed))}
        </div>
        {d.acceptUsed && (
          <p className="text-xs text-muted-foreground">
            {L("نخبر أيضًا بائعي سوق المستعمل الذين لديهم قطع مطابقة.", "We also tell used-market sellers with matching parts.")}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <label className="space-y-1.5 text-sm sm:col-span-2">
          <span className="font-medium">{L("القسم", "Category")}</span>
          <select
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={d.categoryId}
            onChange={(e) => set("categoryId", e.target.value)}
          >
            {/* Without a category the request reaches a limited number of top traders (server cap). */}
            <option value="">{L("غير محدد — أرسل لأفضل التجار", "Not sure — send to top traders")}</option>
            {categories.map((c) =>
              c.children?.length ? (
                <optgroup key={c.id} label={name({ nameAr: c.nameAr, nameEn: c.name })}>
                  <option value={c.id}>{name({ nameAr: c.nameAr, nameEn: c.name })}</option>
                  {c.children.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {name({ nameAr: ch.nameAr, nameEn: ch.name })}
                    </option>
                  ))}
                </optgroup>
              ) : (
                <option key={c.id} value={c.id}>
                  {name({ nameAr: c.nameAr, nameEn: c.name })}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="space-y-1.5 text-sm">
          <span className="font-medium">{L("الماركة", "Brand")}</span>
          <Input maxLength={100} value={d.brand} onChange={(e) => set("brand", e.target.value)} className="h-11" />
        </label>
        <label className="space-y-1.5 text-sm">
          <span className="font-medium">{L("الكمية", "Quantity")}</span>
          <Input
            type="number"
            min={1}
            max={10000}
            value={d.quantity}
            onChange={(e) => set("quantity", Math.max(1, Number(e.target.value) || 1))}
            className="h-11"
          />
        </label>
        {!compact && (
          <>
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">{L("القدرة (حصان)", "Power (HP)")}</span>
              <Input inputMode="decimal" value={d.horsepower} onChange={(e) => set("horsepower", e.target.value)} className="h-11" />
            </label>
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">{L("السرعة", "Speed")}</span>
              <Input maxLength={40} placeholder="1 m/s" value={d.speed} onChange={(e) => set("speed", e.target.value)} className="h-11" />
            </label>
          </>
        )}
      </div>

      {!compact && <QuoteLinesEditor lines={d.lines} onChange={(lines) => set("lines", lines)} />}

      {!compact && (
        <div className="space-y-2">
          <Label>{L("ملفات (اختياري)", "Files (optional)")}</Label>
          <MarketFilePicker
            files={d.files}
            onChange={(files) => set("files", files)}
            max={MAX_REQUEST_FILES}
            onNeedLogin={() => {
              if (user) return false;
              setNeedLogin(true);
              return true;
            }}
          />
        </div>
      )}

      <div className="space-y-2">
        <Label>{L("مكان التسليم", "Delivery location")}</Label>
        <CountryRegionPicker value={place} onChange={setPlace} defaultCountry={user?.countryCode} />
      </div>

      <Button type="submit" variant="electric" size="lg" className="w-full" disabled={!canSubmit || submitting}>
        {submitting ? <Loader2 className="animate-spin" /> : <Send className="rtl:-scale-x-100" />}
        {L("أرسل الطلب للتجار", "Send to traders")}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {L(
          "مجاناً. تصلك عروض الأسعار على الموقع وعلى واتساب، وتختار الأنسب وتتواصل مع التاجر مباشرة.",
          "Free. Offers reach you here and on WhatsApp; pick the best and contact the trader directly.",
        )}
      </p>

      <Dialog open={needLogin} onOpenChange={setNeedLogin}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{L("ادخل برقم موبايلك", "Sign in with your mobile")}</DialogTitle>
          </DialogHeader>
          <PhoneOtpLogin
            onSuccess={() => {
              setNeedLogin(false);
              toast.success(L("أهلاً بك! أكمل طلبك", "Welcome! Finish your request"));
            }}
          />
        </DialogContent>
      </Dialog>
    </form>
  );
}
