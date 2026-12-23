"use client";

/**
 * OWNER: agent "PROVIDERS". «اطلب فني» on the web (POST /service-jobs):
 * service, problem, photos/voice, elevator facts, place and time. Sign-in is
 * asked for at submit (the draft stays in the page).
 */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, MapPin, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { compressImage } from "@/lib/market/compress";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { CountryRegionPicker, type PlaceValue } from "@/components/market/CountryRegionPicker";
import { VoiceNoteRecorder } from "@/components/market/VoiceNoteRecorder";
import { OTHER_CATEGORY_SLUG, servicesApi } from "../_lib/api";
import { ELEVATOR_LABEL } from "../_lib/labels";
import { CategoryButtons, useCategories } from "../_ui/bits";
import { parseOfferPrefill, prefillDetails, prefillTitle, type OfferPrefill } from "@/lib/services/offer-request";
import { WaitlistCard } from "@/components/pilot/WaitlistCard";
import { ProviderDisclaimer } from "@/components/legal/SafetyDisclaimer";
import { pilotRefusal } from "@/lib/pilot";
import { arServiceProviders } from "@/lib/i18n/plural";

const MAX_IMAGES = 6;

export function RequestJobClient() {
  const { L } = useMarket();
  const router = useRouter();
  const { user } = useAuthStore();
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [outOfArea, setOutOfArea] = useState<{ message?: string } | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [voice, setVoice] = useState<Blob | null>(null);
  const [kind, setKind] = useState("");
  const [floors, setFloors] = useState("");
  const [brand, setBrand] = useState("");
  const [place, setPlace] = useState<PlaceValue>({ countryCode: "", regionId: "", city: "" });
  const [preferredTime, setPreferredTime] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);
  // «فني فوري»: the address line and (optionally) my location, so the nearest technician is matched.
  const [addressLine, setAddressLine] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const locate = () => {
    if (!navigator.geolocation) return toast.error(L("متصفحك لا يدعم تحديد الموقع.", "Your browser cannot share your location."));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        // 1 = the visitor (or the browser setting) refused; say how to allow it.
        toast.error(
          err.code === 1
            ? L("اسمح للموقع بمعرفة مكانك من إعدادات المتصفح، أو اكتب العنوان فقط.", "Allow location for this site in your browser settings, or just type the address.")
            : L("تعذّر تحديد موقعك. يمكنك كتابة العنوان فقط.", "Could not get your location. You can type the address only."),
        );
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };
  const categories = useCategories(place.countryCode);
  // «خدمات أخرى» (v11): the customer says which service; it reaches providers offering «other».
  const [otherService, setOtherService] = useState("");
  const isOther = !!categoryId && categories.find((c) => c.id === categoryId)?.slug === OTHER_CATEGORY_SLUG;

  // Entry links (home, service pages, calculator, the old /services/book)
  // pre-select the service by slug and carry what the visitor already told
  // us (lib/services/offer-request.ts). Read once from the URL on mount, so
  // the page needs no Suspense boundary and still renders on the server.
  const [prefill, setPrefill] = useState<OfferPrefill | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const p = parseOfferPrefill(new URLSearchParams(window.location.search));
    setQuery(window.location.search);
    setPrefill(p);
    if (p.urgent) setUrgent(true);
    if (p.floors) setFloors(String(p.floors));
    if (p.elevatorType && p.elevatorType in ELEVATOR_LABEL) setKind(p.elevatorType);
    // The title does not depend on the category, except for a repair (see prefillTitle).
    if (p.service !== "repair") {
      const line = prefillTitle(p, L, true);
      if (line) setTitle((t) => t || line);
    }
    const details = prefillDetails(p, L);
    if (details) setDescription((d) => d || details);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Once the categories arrive: select the one asked for (a repair without
  // its category gets a title instead).
  const prefilled = useRef(false);
  useEffect(() => {
    if (!prefill || prefilled.current || !categories.length) return;
    prefilled.current = true;
    const match = prefill.service ? categories.find((c) => c.slug === prefill.service) : undefined;
    if (match) setCategoryId((id) => id ?? match.id);
    if (prefill.service === "repair" && !match) {
      const line = prefillTitle(prefill, L, false);
      if (line) setTitle((t) => t || line);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill, categories]);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    setUploading(true);
    try {
      for (const f of Array.from(files).slice(0, MAX_IMAGES - images.length)) {
        const { url } = await apiClient.uploadImage(await compressImage(f));
        setImages((prev) => [...prev, url].slice(0, MAX_IMAGES));
      }
    } catch (err) {
      toast.error(apiError(err, L("تعذّر رفع الصورة", "Could not upload the image")));
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!categoryId) return toast.error(L("اختر الخدمة.", "Choose the service."));
    if (title.trim().length < 2) return toast.error(L("اكتب المشكلة في سطر.", "Describe the problem in one line."));
    if (isOther && otherService.trim().length < 2) return toast.error(L("اكتب الخدمة التي تحتاجها.", "Write the service you need."));
    if (!place.countryCode || !place.regionId) return toast.error(L("اختر الدولة والمنطقة.", "Choose the country and region."));
    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent(`/technicians/request${query}`)}`);
      return;
    }
    setBusy(true);
    try {
      let voiceNoteUrl: string | undefined;
      if (voice) {
        const ext = voice.type.includes("mp4") ? "m4a" : voice.type.includes("ogg") ? "ogg" : "webm";
        voiceNoteUrl = (await apiClient.uploadVoiceNote(voice, `voice.${ext}`)).url;
      }
      const n = parseInt(floors, 10);
      const elevator = { ...(kind ? { type: kind } : {}), ...(n > 0 ? { floors: n } : {}) };
      const job = await servicesApi.createJob({
        categoryId,
        title: title.trim(),
        otherService: isOther ? otherService.trim() : undefined,
        description: description.trim() || undefined,
        elevator: Object.keys(elevator).length ? elevator : undefined,
        brand: brand.trim() || undefined,
        images: images.length ? images : undefined,
        voiceNoteUrl,
        countryCode: place.countryCode,
        regionId: place.regionId,
        city: place.city.trim() || undefined,
        preferredTime: preferredTime.trim() || undefined,
        urgent,
        addressLine: addressLine.trim() || undefined,
        latitude: coords?.lat,
        longitude: coords?.lng,
        source: "WEB",
      });
      if (job.instant) {
        toast.success(L("نبحث لك عن أقرب فني متاح.", "Looking for the nearest technician."));
        router.push(`/technicians/jobs/${job.id}`);
        return;
      }
      toast.success(
        job.providersNotified
          ? L(`أُرسل طلبك إلى ${arServiceProviders(job.providersNotified)}.`, `Your request was sent to ${job.providersNotified} ${job.providersNotified === 1 ? "provider" : "providers"}.`)
          : L("استلمنا طلبك، وسنرسله إلى الفنيين المناسبين فور توفرهم.", "We got your request and will send it to suitable technicians."),
      );
      router.push(`/technicians/jobs/${job.id}${job.providersNotified ? `?sent=${job.providersNotified}` : ""}`);
    } catch (err) {
      const pilot = pilotRefusal(err);
      if (pilot?.code === "PILOT_OUT_OF_AREA") {
        setOutOfArea({ message: pilot.message });
        return;
      }
      toast.error(apiError(err, L("تعذّر إرسال الطلب", "Could not send the request")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">{L("اطلب فنيًّا أو شركة", "Request a technician or company")}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {L(
            "صف ما تحتاجه، فيرسل لك فنيون وشركات موثّقون عروضهم بسعر الزيارة والعمل. قارن بينهم وتواصل مع من تختاره مباشرة، دون رسوم لمونترا.",
            "Describe what you need and verified technicians and companies send offers with their visit fee and price. Compare them and contact the one you choose directly, with no fee to Montra.",
          )}
        </p>
        <ProviderDisclaimer />
      </div>
      {outOfArea ? (
        <WaitlistCard countryCode={place.countryCode} regionId={place.regionId || null} city={place.city.trim() || null} section="technicians" message={outOfArea.message} />
      ) : null}
      <section className="rounded-lg bg-card shadow-1 flex flex-col gap-4 p-4">
        <div className="space-y-2">
          <p className="text-sm font-semibold">{L("ما الخدمة التي تحتاجها؟", "What service do you need?")}</p>
          <CategoryButtons list={categories} selected={categoryId ? [categoryId] : []} onToggle={setCategoryId} />
        </div>
        {isOther && (
          <div className="space-y-1">
            <label className="text-sm font-semibold" htmlFor="job-other">{L("ما الخدمة المطلوبة؟", "Which service do you need?")}</label>
            <Input id="job-other" value={otherService} onChange={(e) => setOtherService(e.target.value)} maxLength={120} placeholder={L("مثال: عزل البئر ضد المياه", "e.g. shaft waterproofing")} />
          </div>
        )}
        <div className="space-y-1">
          <label className="text-sm font-semibold" htmlFor="job-title">{L("اكتب المشكلة في سطر", "Describe the problem in one line")}</label>
          <Input id="job-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={L("مثال: المصعد متوقف بين الدورين", "e.g. The elevator is stuck between floors")} />
          <p className="text-xs text-muted-foreground">{L("لا تكتب رقم هاتفك: سيصلك التواصل عبر العروض.", "Do not type your phone number: providers reach you through their offers.")}</p>
        </div>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} placeholder={L("تفاصيل إضافية (اختياري)", "More details (optional)")} />
        <div className="space-y-2">
          <p className="text-sm font-semibold">{L("صور (اختياري)", "Photos (optional)")}</p>
          <div className="flex flex-wrap gap-2">
            {images.map((u, i) => (
              <div key={u} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" className="size-20 rounded-md object-cover" />
                <button type="button" className="absolute -end-2 -top-2 rounded-full bg-card p-1 shadow" onClick={() => setImages((p) => p.filter((_, j) => j !== i))} aria-label={L("حذف", "Remove")}>
                  <X className="size-3" />
                </button>
              </div>
            ))}
            {images.length < MAX_IMAGES && (
              <label className="flex size-20 cursor-pointer items-center justify-center rounded-md border border-dashed">
                {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => void addFiles(e.target.files)} />
              </label>
            )}
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold">{L("رسالة صوتية (اختياري)", "Voice note (optional)")}</p>
          <VoiceNoteRecorder value={voice} onChange={setVoice} />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <select className="h-10 rounded border bg-card px-3 text-sm" value={kind} onChange={(e) => setKind(e.target.value)} aria-label={L("نوع المصعد", "Elevator type")}>
            <option value="">{L("نوع المصعد", "Elevator type")}</option>
            {Object.entries(ELEVATOR_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{L(...v)}</option>
            ))}
          </select>
          <Input value={floors} onChange={(e) => setFloors(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder={L("عدد الأدوار", "Floors")} dir="ltr" />
          <Input value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={100} placeholder={L("الماركة (اختياري)", "Brand (optional)")} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold">{L("مكان العمل", "Where is the job?")}</p>
          <CountryRegionPicker value={place} onChange={setPlace} defaultCountry={user?.countryCode ?? null} />
        </div>
        <div className="space-y-2">
          <Input value={addressLine} onChange={(e) => setAddressLine(e.target.value)} maxLength={300} placeholder={L("العنوان بالتفصيل (الشارع والعمارة) - اختياري", "Street address (optional)")} aria-label={L("العنوان", "Address")} />
          <button type="button" onClick={locate} disabled={locating} className="focus-ring press flex h-11 items-center gap-2 rounded-md bg-muted px-4 text-sm font-semibold">
            {locating ? <Loader2 className="size-4 animate-spin" /> : <MapPin className="size-4" />}
            {coords ? L("تم تحديد موقعك", "Location added") : L("استخدم موقعي لأقرب فني", "Use my location for the nearest technician")}
          </button>
        </div>
        <Input value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)} maxLength={200} placeholder={L("الموعد المناسب (مثال: هذا الأسبوع صباحًا)", "Preferred time (e.g. this week, mornings)")} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
          {L("عاجل", "Urgent")}
        </label>
        <Button variant="electric" className="w-full" onClick={submit} disabled={busy || uploading}>
          {busy && <Loader2 className="animate-spin" />}
          {L("أرسل الطلب", "Send request")}
        </Button>
      </section>
    </div>
  );
}
