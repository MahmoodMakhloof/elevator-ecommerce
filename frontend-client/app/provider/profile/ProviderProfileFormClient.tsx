"use client";

/**
 * OWNER: agent "PROVIDERS". Create / edit my public provider profile
 * (PUT /provider/profile). Verified technicians and companies only.
 * v11: «خدمات أخرى» asks which (otherServices); «أعمال سابقة» per service lives at /provider/works.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, MapPin, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { compressImage } from "@/lib/market/compress";
import type { Country, Region } from "@/lib/market/types";
import { apiError, useMarket } from "@/components/market/shared";
import { useAuthStore } from "@/lib/store/auth.store";
import { OTHER_CATEGORY_SLUG, servicesApi } from "../../technicians/_lib/api";
import { CategoryButtons, useCategories } from "../../technicians/_ui/bits";
import { ProviderGate, useMyProvider } from "../_guard";

const MAX_PORTFOLIO = 12;

export function ProviderProfileFormClient() {
  const { L, name } = useMarket();
  const router = useRouter();
  const { me, error } = useMyProvider("/provider/profile");
  const [ready, setReady] = useState(false);
  const [countries, setCountries] = useState<Country[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [bio, setBio] = useState("");
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [countryCode, setCountryCode] = useState("EG");
  const [whole, setWhole] = useState(false);
  const [regionIds, setRegionIds] = useState<string[]>([]);
  const [brands, setBrands] = useState("");
  const [years, setYears] = useState("");
  const [portfolio, setPortfolio] = useState<string[]>([]);
  const [accepting, setAccepting] = useState(true);
  // «فني فوري»: my base point (optional), so instant requests reach the nearest technician first.
  const [base, setBase] = useState<{ lat: number; lng: number } | null>(null);
  const [otherServices, setOtherServices] = useState("");
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const categoryList = useCategories(countryCode);
  const otherId = categoryList.find((c) => c.slug === OTHER_CATEGORY_SLUG)?.id ?? null;
  const offersOther = !!otherId && categoryIds.includes(otherId);

  useEffect(() => {
    apiClient.getCountries(true).then(setCountries).catch(() => undefined);
  }, []);
  useEffect(() => {
    apiClient.getRegions(countryCode).then(setRegions).catch(() => setRegions([]));
  }, [countryCode]);
  useEffect(() => {
    if (!me || ready) return;
    const p = me.profile;
    if (p) {
      setDisplayName(p.displayName);
      setLogo(p.logo);
      setBio(p.bio ?? "");
      setCategoryIds(p.categories.map((c) => c.id));
      setCountryCode(p.countryCode);
      setWhole(p.coversWholeCountry);
      setRegionIds(p.regions.map((r) => r.id));
      setBrands(p.brands.join(", "));
      setYears(p.yearsExperience != null ? String(p.yearsExperience) : "");
      setPortfolio(p.portfolio);
      setAccepting(p.acceptingJobs);
      if (p.baseLatitude != null && p.baseLongitude != null) setBase({ lat: p.baseLatitude, lng: p.baseLongitude });
      setOtherServices(p.otherServices ?? "");
    } else if (me.suggested) {
      setDisplayName(me.suggested.displayName);
      setCountryCode(me.suggested.countryCode);
    }
    setReady(true);
  }, [me, ready]);

  const upload = async (files: FileList | null, onUrl: (u: string) => void, max: number) => {
    if (!files) return;
    setUploading(true);
    try {
      for (const f of Array.from(files).slice(0, max)) onUrl((await apiClient.uploadImage(await compressImage(f))).url);
    } catch (err) {
      toast.error(apiError(err, L("تعذّر رفع الصورة", "Could not upload the image")));
    } finally {
      setUploading(false);
    }
  };
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = async () => {
    if (displayName.trim().length < 2) return toast.error(L("اكتب الاسم الظاهر.", "Enter the display name."));
    if (!categoryIds.length) return toast.error(L("اختر خدمة واحدة على الأقل.", "Choose at least one service."));
    if (!whole && !regionIds.length) return toast.error(L("اختر مناطق عملك أو كل الدولة.", "Choose your regions or the whole country."));
    if (offersOther && otherServices.trim().length < 2) return toast.error(L("اكتب الخدمات الأخرى التي تقدّمها.", "Write the other services you offer."));
    setBusy(true);
    try {
      const y = parseInt(years, 10);
      await servicesApi.saveProfile({
        displayName: displayName.trim(),
        logo: logo ?? undefined,
        bio: bio.trim() || undefined,
        countryCode,
        coversWholeCountry: whole,
        regionIds: whole ? [] : regionIds,
        categoryIds,
        brands: brands.split(/[,،]/).map((b) => b.trim()).filter(Boolean),
        yearsExperience: Number.isFinite(y) && y >= 0 ? y : undefined,
        portfolio,
        acceptingJobs: accepting,
        ...(base ? { baseLatitude: base.lat, baseLongitude: base.lng } : {}),
        otherServices: offersOther ? otherServices.trim() : "",
      });
      toast.success(L("تم حفظ ملفك.", "Your profile was saved."));
      // The first save makes the account a provider: the home, the menus and the tenders read it from the account.
      void useAuthStore.getState().fetchUser();
      router.push("/provider");
    } catch (err) {
      toast.error(apiError(err, L("تعذّر حفظ الملف", "Could not save the profile")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProviderGate me={me} error={error} allowNoProfile>
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
        <h1 className="text-2xl font-bold">{L("ملف مقدّم الخدمة", "Provider profile")}</h1>
        <section className="rounded-lg bg-card shadow-1 flex flex-col gap-4 p-4">
          <div className="flex items-center gap-4">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="size-16 rounded-full object-cover" />
            ) : (
              <span className="size-16 rounded-full bg-muted" />
            )}
            <label className="cursor-pointer text-sm text-primary">
              {L("الشعار أو الصورة", "Logo or photo")}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => void upload(e.target.files, setLogo, 1)} />
            </label>
          </div>
          <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={150} placeholder={L("الاسم الظاهر", "Display name")} />
          <div className="space-y-1">
            <Textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={2000} placeholder={L("نبذة", "About")} />
            <p className="text-xs text-muted-foreground">{L("لا تكتب أرقام هاتف: تُخفى تلقائيًا.", "Do not type phone numbers: they are hidden automatically.")}</p>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">{L("الخدمات", "Services")}</p>
            <CategoryButtons list={categoryList} selected={categoryIds} onToggle={(id) => setCategoryIds((p) => toggle(p, id))} />
            {offersOther && (
              <div className="space-y-1">
                <Input
                  value={otherServices}
                  onChange={(e) => setOtherServices(e.target.value)}
                  maxLength={200}
                  placeholder={L("ما الخدمات الأخرى التي تقدّمها؟", "Which other services do you offer?")}
                  aria-label={L("ما الخدمات الأخرى التي تقدّمها؟", "Which other services do you offer?")}
                />
                <p className="text-xs text-muted-foreground">{L("مثال: عزل الآبار، تركيب كاميرات المصاعد.", "For example: shaft waterproofing, elevator cameras.")}</p>
              </div>
            )}
            <Link href="/provider/works" className="focus-ring inline-flex min-h-11 items-center text-sm font-semibold text-action-text">
              {L("أضف صور أعمالك السابقة لكل خدمة", "Add photos of your past work for each service")}
            </Link>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">{L("مناطق العمل", "Coverage")}</p>
            <select className="h-10 w-full rounded border bg-card px-3 text-sm" value={countryCode} onChange={(e) => { setCountryCode(e.target.value); setRegionIds([]); }} aria-label={L("الدولة", "Country")}>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>{name(c)}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} />
              {L("أعمل في كل مناطق الدولة", "I work in every region of the country")}
            </label>
            {!whole && (
              <div className="flex flex-wrap gap-2">
                {regions.map((r) => (
                  <Button key={r.id} type="button" size="sm" variant={regionIds.includes(r.id) ? "default" : "outline"} onClick={() => setRegionIds((p) => toggle(p, r.id))}>
                    {name(r)}
                  </Button>
                ))}
              </div>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input dir="ltr" value={brands} onChange={(e) => setBrands(e.target.value)} placeholder={L("الماركات: Otis, Kone", "Brands: Otis, Kone")} />
            <Input dir="ltr" inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value.replace(/\D/g, ""))} placeholder={L("سنوات الخبرة", "Years of experience")} />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">{L("صور أعمال سابقة", "Photos of past work")}</p>
            <div className="flex flex-wrap gap-2">
              {portfolio.map((u, i) => (
                <div key={u} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="" className="size-20 rounded-md object-cover" />
                  <button type="button" className="absolute -end-2 -top-2 rounded-full bg-card p-1 shadow" onClick={() => setPortfolio((p) => p.filter((_, j) => j !== i))} aria-label={L("حذف", "Remove")}>
                    <X className="size-3" />
                  </button>
                </div>
              ))}
              {portfolio.length < MAX_PORTFOLIO && (
                <label className="flex size-20 cursor-pointer items-center justify-center rounded-md border border-dashed">
                  {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void upload(e.target.files, (u) => setPortfolio((p) => [...p, u].slice(0, MAX_PORTFOLIO)), MAX_PORTFOLIO - portfolio.length)}
                  />
                </label>
              )}
            </div>
          </div>
          <div className="space-y-1">
            <button
              type="button"
              className="focus-ring press flex h-11 items-center gap-2 rounded-md bg-muted px-4 text-sm font-semibold"
              onClick={() =>
                navigator.geolocation?.getCurrentPosition(
                  (pos) => setBase({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
                  () => toast.error(L("تعذّر تحديد موقعك.", "Could not get your location.")),
                  { enableHighAccuracy: true, timeout: 10_000 },
                )
              }
            >
              <MapPin className="size-4" />
              {base ? L("تم حفظ موقع عملي (اضغط للتحديث)", "Base location set (tap to update)") : L("حدّد موقع عملي للطلبات الفورية", "Set my base location for instant jobs")}
            </button>
            <p className="m-0 text-xs text-muted-foreground">{L("يُستخدم لإرسال الطلبات الفورية لأقرب فني. لا يظهر للعملاء.", "Used to send instant jobs to the nearest technician. Customers never see it.")}</p>
          </div>
          {me?.profile && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={accepting} onChange={(e) => setAccepting(e.target.checked)} />
              {L("أستقبل طلبات جديدة", "Taking new jobs")}
            </label>
          )}
          <Button variant="electric" className="w-full" onClick={save} disabled={busy || uploading}>
            {busy && <Loader2 className="animate-spin" />}
            {L("حفظ", "Save")}
          </Button>
        </section>
      </div>
    </ProviderGate>
  );
}
