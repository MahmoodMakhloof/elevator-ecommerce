"use client";

/**
 * /l/request — the ad / QR landing page: one screen, no catalogue.
 * A photo, a few words or a voice note, a country, then the WhatsApp code
 * (the existing OTP sign-in) and the request goes out. Server-side rate limits
 * and the daily request cap are the existing ones.
 *
 * Meta: the browser Pixel «Lead» and the server Conversions API «Lead» share
 * one event id (lib/attribution/meta-lead.ts).
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, MessageCircle, X } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { attributionPayload, readFirstTouch } from "@/lib/attribution/capture";
import { metaContext, newLeadEventId, trackMetaLead } from "@/lib/attribution/meta-lead";
import { compressImage } from "@/lib/market/compress";
import type { Country } from "@/lib/market/types";
import { useAuthStore } from "@/lib/store/auth.store";
import { whatsappHref } from "@/lib/site-config";
import { PhoneOtpLogin } from "@/components/market/PhoneOtpLogin";
import { VoiceNoteRecorder } from "@/components/market/VoiceNoteRecorder";
import { apiError, useMarket } from "@/components/market/shared";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { WaitlistCard } from "@/components/pilot/WaitlistCard";
import { pilotRefusal } from "@/lib/pilot";

const MAX_PHOTOS = 3;
const control = "focus-ring h-12 w-full rounded-md border-[1.5px] border-input bg-card px-3 text-[15px]";

/** wa.me prefill tag so the bot can attribute the chat: «#QR-…», «#REF-…», «#C-…». */
function whatsappTag(): string {
  const t = readFirstTouch();
  if (t?.qrCode) return ` #QR-${t.qrCode}`;
  if (t?.refCode) return ` #REF-${t.refCode}`;
  if (t?.utmCampaign && /^[A-Za-z0-9_-]{2,60}$/.test(t.utmCampaign)) return ` #C-${t.utmCampaign}`;
  return "";
}

export function LandingRequest() {
  const { L } = useMarket();
  const router = useRouter();
  const { contact } = useSiteConfig();
  const user = useAuthStore((s) => s.user);
  const fetchUser = useAuthStore((s) => s.fetchUser);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState("EG");
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [voice, setVoice] = useState<Blob | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [outOfArea, setOutOfArea] = useState<{ message?: string } | null>(null);
  const eventId = useRef<string>("");
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void fetchUser?.();
    const qs = new URLSearchParams(window.location.search);
    Promise.all([apiClient.getCountries(true), apiClient.detectCountry().catch(() => null)])
      .then(([list, geo]) => {
        setCountries(list);
        const wanted = qs.get("c")?.toUpperCase();
        if (wanted && list.some((x) => x.code === wanted)) setCountryCode(wanted);
        else if (geo?.detected && list.some((x) => x.code === geo.detected)) setCountryCode(geo.detected);
      })
      .catch(() => undefined);
  }, [fetchUser]);

  useEffect(() => {
    const urls = photos.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [photos]);

  const hasContent = text.trim().length >= 2 || photos.length > 0 || !!voice;

  const send = async () => {
    setSubmitting(true);
    try {
      let voiceNoteUrl: string | undefined;
      if (voice) {
        const ext = voice.type.includes("mp4") ? "m4a" : voice.type.includes("ogg") ? "ogg" : "webm";
        voiceNoteUrl = (await apiClient.uploadRequestVoice(voice, `voice.${ext}`)).url;
      }
      const images: string[] = [];
      for (const f of photos) images.push((await apiClient.uploadRequestPhoto(await compressImage(f))).url);
      eventId.current ||= newLeadEventId();
      const title = text.trim().length >= 2 ? text.trim().slice(0, 200) : undefined;
      const created = await apiClient.createPartRequest({
        ...(title ? { title } : {}),
        images: images.length ? images : undefined,
        voiceNoteUrl,
        countryCode,
        attribution: attributionPayload({ landingPath: "/l/request", ...metaContext(eventId.current) }),
      });
      trackMetaLead(eventId.current);
      toast.success(L("أُرسل طلبك إلى التجار", "Your request was sent to traders"));
      router.push(`/market/requests/${created.id}?sent=${Math.max(0, Number(created.tradersNotified) || 0)}`);
    } catch (err) {
      const pilot = pilotRefusal(err);
      if (pilot?.code === "PILOT_OUT_OF_AREA") {
        setOutOfArea({ message: pilot.message });
        return;
      }
      toast.error(apiError(err, L("تعذّر إرسال الطلب. حاول مرة أخرى", "Could not send the request, try again")));
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit = () => {
    if (!hasContent || submitting) return;
    if (!user) {
      setNeedLogin(true);
      return;
    }
    void send();
  };

  const wa = whatsappHref(
    contact.whatsapp,
    `${L("السلام عليكم، أحتاج قطعة مصعد.", "Hello, I need an elevator part.")}${whatsappTag()}`,
  );

  if (needLogin && !user) {
    return (
      <main data-v2 className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 py-6">
        <h1 className="m-0 text-xl font-bold">{L("أكمل برقم موبايلك", "Continue with your phone")}</h1>
        <p className="m-0 text-[14px] text-muted-foreground">
          {L("سنرسل لك رمزًا على واتساب لتصلك العروض على الرقم نفسه.", "We send a code on WhatsApp so the offers reach you on the same number.")}
        </p>
        <PhoneOtpLogin
          embedded
          onSuccess={() => {
            setNeedLogin(false);
            void send();
          }}
        />
      </main>
    );
  }

  return (
    <main data-v2 className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 py-6">
      {outOfArea ? <WaitlistCard countryCode={countryCode} section="market" message={outOfArea.message} /> : null}
      <header className="flex flex-col gap-1">
        <h1 className="m-0 text-2xl font-extrabold leading-tight">{L("تحتاج قطعة مصعد؟", "Need an elevator part?")}</h1>
        <p className="m-0 text-[14px] text-muted-foreground">
          {L("صوّرها أو اكتب اسمها، وتصلك عروض من تجار في بلدك مجانًا.", "Snap it or name it, and get offers from traders in your country. Free.")}
        </p>
      </header>

      <div className="flex items-center gap-2">
        {previews.map((src, i) => (
          <span key={src} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="size-16 rounded-md object-cover" />
            <button
              type="button"
              aria-label={L("احذف الصورة", "Remove photo")}
              onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
              className="focus-ring absolute -end-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-card shadow-2"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </span>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            onClick={() => camera.current?.click()}
            className="focus-ring press flex h-16 flex-1 items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-border-strong text-[14px] font-semibold"
          >
            <Camera aria-hidden className="size-5" /> {L("صوّر القطعة", "Photo of the part")}
          </button>
        )}
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setPhotos((p) => [...p, ...Array.from(e.target.files ?? [])].slice(0, MAX_PHOTOS))} />
        <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={(e) => setPhotos((p) => [...p, ...Array.from(e.target.files ?? [])].slice(0, MAX_PHOTOS))} />
      </div>
      {photos.length === 0 && (
        <button type="button" onClick={() => gallery.current?.click()} className="focus-ring -mt-2 self-start text-[13px] font-semibold text-action underline">
          {L("أو اختر من الصور", "Or pick from your photos")}
        </button>
      )}

      <VoiceNoteRecorder value={voice} onChange={setVoice} />

      <label htmlFor="lp-text" className="flex flex-col gap-2 text-[13px] font-semibold">
        {L("اسم القطعة أو وصفها (اختياري مع الصورة أو الصوت)", "Part name or description (optional with a photo or voice note)")}
        <Textarea id="lp-text" rows={2} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} className="font-normal" />
      </label>

      <label htmlFor="lp-country" className="flex flex-col gap-2 text-[13px] font-semibold">
        {L("البلد", "Country")}
        <select id="lp-country" className={control} value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
          {(countries.length ? countries : [{ code: "EG", nameAr: "مصر", nameEn: "Egypt" } as Country]).map((c) => (
            <option key={c.code} value={c.code}>
              {L(c.nameAr, c.nameEn)}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        disabled={!hasContent || submitting}
        onClick={onSubmit}
        className="focus-ring press mt-1 flex h-14 items-center justify-center gap-2 rounded-md bg-action text-[16px] font-bold text-action-foreground disabled:opacity-50"
      >
        {submitting ? <Loader2 aria-hidden className="size-5 animate-spin" /> : null}
        {L("أرسل الطلب إلى التجار", "Send to traders")}
      </button>

      {wa ? (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="focus-ring press flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-border-strong text-[15px] font-semibold"
        >
          <MessageCircle aria-hidden className="size-5" /> {L("راسلنا على واتساب", "Chat on WhatsApp")}
        </a>
      ) : null}
    </main>
  );
}
