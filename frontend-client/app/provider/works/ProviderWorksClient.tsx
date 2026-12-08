"use client";

/**
 * «أعمال سابقة» (v11 roles): per service a technician or company offers, a short
 * caption and up to 8 photos of past work, as proof (GET /provider/works,
 * PUT /provider/works/:categoryId). Photos: POST /upload/image (public media,
 * validated server-side). Shown on the public profile and with each offer for
 * that service; admins review them during verification and may hide a photo.
 * Open to verified pros, applicants and declared technicians/companies (403 for others).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Images, ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, StateView } from "@/components/v2/StateView";
import { apiClient } from "@/lib/api/client";
import { compressImage } from "@/lib/market/compress";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { apiStatus, servicesApi, type MyProvider, type MyWork, type MyWorks, type WorkGroup } from "../../technicians/_lib/api";
import { CategoryButtons, useCategories } from "../../technicians/_ui/bits";

type Cat = WorkGroup["category"];

export function ProviderWorksClient() {
  const { L } = useMarket();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [works, setWorks] = useState<MyWorks | null>(null);
  const [me, setMe] = useState<MyProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [extra, setExtra] = useState<string[]>([]);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=${encodeURIComponent("/provider/works")}`);
  }, [sessionState, router]);

  const load = useCallback(() => {
    setError(null);
    servicesApi
      .myWorks()
      .then(setWorks)
      .catch((err) => (apiStatus(err) === 403 ? setForbidden(true) : setError(apiError(err, L("تعذّر التحميل", "Could not load")))));
    servicesApi.me().then(setMe).catch(() => undefined);
  }, [L]);
  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const countryCode = me?.profile?.countryCode ?? me?.suggested?.countryCode ?? user?.countryCode ?? null;
  const categories = useCategories(countryCode);
  const hasProfile = !!me?.profile;

  const sections = useMemo(() => {
    const out: Cat[] = [];
    const seen = new Set<string>();
    const push = (c: Cat | undefined) => {
      if (c && !seen.has(c.id)) {
        seen.add(c.id);
        out.push(c);
      }
    };
    for (const c of me?.profile?.categories ?? []) push(c);
    for (const w of works?.items ?? []) push(w.category);
    for (const id of extra) push(categories.find((c) => c.id === id));
    return out;
  }, [me, works, extra, categories]);

  if (forbidden) {
    return (
      <StateView
        className="mx-auto my-8 max-w-xl rounded-lg bg-card shadow-1"
        icon={<Images strokeWidth={1.75} />}
        title={<span role="heading" aria-level={1}>{L("أعمال سابقة", "Past work")}</span>}
        body={L(
          "هذه الميزة للفنيين والشركات. اختر «فني» أو «شركة مصاعد» في ملفك الشخصي، أو قدّم طلب التوثيق.",
          "This is for technicians and companies. Choose «Technician» or «Elevator company» in your profile, or apply for verification.",
        )}
        action={
          <Link href="/profile/verification" className="focus-ring press flex h-12 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">
            {L("وثّق حسابك", "Verify my account")}
          </Link>
        }
      />
    );
  }
  if (error && !works) return <ErrorState className="mx-auto max-w-xl" message={error} onRetry={load} />;
  if (!works) return <div aria-busy className="mx-auto flex max-w-2xl flex-col gap-3 px-4 py-8"><div className="skeleton h-10 rounded-lg" /><div className="skeleton h-48 rounded-lg" /></div>;

  const offered = new Set(works.offeredCategoryIds);
  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <h1 className="text-2xl font-bold">{L("أعمال سابقة", "Past work")}</h1>
      <p className="text-sm text-muted-foreground">
        {L(
          `أضف حتى ${works.max} صور ووصفًا قصيرًا لكل خدمة تقدّمها. تظهر في ملفك العام وفي عروضك ليطمئن العميل. يراجعها فريق مونترا ضمن التوثيق.`,
          `Add up to ${works.max} photos and a short description for each service you offer. They appear on your public profile and your offers. Montra reviews them during verification.`,
        )}
      </p>
      {!hasProfile && (
        <section className="space-y-2 rounded-lg bg-card p-4 shadow-1">
          <p className="text-sm font-semibold">{L("اختر الخدمات التي تريد إضافة أعمال لها", "Choose the services to add past work for")}</p>
          <CategoryButtons list={categories} selected={sections.map((s) => s.id)} onToggle={(id) => setExtra((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))} />
        </section>
      )}
      {sections.length === 0 ? (
        <p className="rounded-lg bg-card p-4 text-sm text-muted-foreground shadow-1">
          {L("اختر خدماتك أولًا في ملفك العام، ثم أضف صور أعمالك لكل خدمة.", "Choose your services in your public profile first, then add photos for each.")}{" "}
          {hasProfile && <Link href="/provider/profile" className="font-semibold text-action-text">{L("ملفي", "My profile")}</Link>}
        </p>
      ) : (
        sections.map((c) => (
          <WorkEditor
            key={c.id}
            category={c}
            work={works.items.find((w) => w.category.id === c.id) ?? null}
            max={works.max}
            maxCaption={works.maxCaption}
            offered={!hasProfile || offered.has(c.id)}
            onSaved={load}
          />
        ))
      )}
    </div>
  );
}

function WorkEditor({ category, work, max, maxCaption, offered, onSaved }: { category: Cat; work: MyWork | null; max: number; maxCaption: number; offered: boolean; onSaved: () => void }) {
  const { L, name } = useMarket();
  const [caption, setCaption] = useState(work?.caption ?? "");
  const [photos, setPhotos] = useState<string[]>(work?.photos.map((p) => p.url) ?? []);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setCaption(work?.caption ?? "");
    setPhotos(work?.photos.map((p) => p.url) ?? []);
  }, [work]);
  const hidden = new Set((work?.photos ?? []).filter((p) => p.hidden).map((p) => p.url));
  const dirty = caption.trim() !== (work?.caption ?? "") || photos.join("\n") !== (work?.photos.map((p) => p.url) ?? []).join("\n");
  const title = name(category);

  const upload = async (files: FileList | null) => {
    if (!files) return;
    setUploading(true);
    try {
      for (const f of Array.from(files).slice(0, max - photos.length)) {
        const { url } = await apiClient.uploadImage(await compressImage(f));
        setPhotos((p) => (p.length < max && !p.includes(url) ? [...p, url] : p));
      }
    } catch (err) {
      toast.error(apiError(err, L("تعذّر رفع الصورة", "Could not upload the image")));
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const res = await servicesApi.saveWork(category.id, { caption: caption.trim() || null, photos });
      toast.success("deleted" in res ? L("تم حذف أعمال هذه الخدمة.", "Past work for this service removed.") : L("تم حفظ أعمالك.", "Your past work is saved."));
      onSaved();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر الحفظ", "Could not save")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1" aria-label={title}>
      <h2 className="m-0 text-base font-semibold">{title}</h2>
      {!offered && <p className="text-xs text-muted-foreground">{L("لا تظهر للعملاء حتى تضيف هذه الخدمة إلى ملفك.", "Customers will not see it until you add this service to your profile.")}</p>}
      <div className="space-y-1">
        <Textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          maxLength={maxCaption}
          placeholder={L("وصف قصير", "Short description")}
          aria-label={L("وصف قصير", "Short description")}
        />
        <p className="text-xs text-muted-foreground">{L("مثال: تركيب مصعد ركاب 8 أدوار، القاهرة 2025.", "For example: 8-floor passenger elevator installed, Cairo 2025.")}</p>
      </div>
      <p className="text-xs text-muted-foreground tabular">{L(`${photos.length} من ${max} صور`, `${photos.length} of ${max} photos`)}</p>
      <div className="flex flex-wrap gap-2">
        {photos.map((u, i) => (
          <div key={u} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt="" className={`size-20 rounded-md object-cover ${hidden.has(u) ? "opacity-40" : ""}`} />
            {hidden.has(u) && <span className="absolute inset-x-0 bottom-0 rounded-b-md bg-ink px-1 text-center text-xs text-white">{L("أخفتها الإدارة", "Hidden by Montra")}</span>}
            <button
              type="button"
              className="absolute -end-2 -top-2 grid size-7 place-items-center rounded-full bg-card shadow"
              onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
              aria-label={L("حذف", "Remove")}
            >
              <X className="size-3" />
            </button>
          </div>
        ))}
        {photos.length < max && (
          <label className="flex size-20 cursor-pointer items-center justify-center rounded-md border border-dashed" aria-label={L("إضافة صور", "Add photos")}>
            {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
            <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => void upload(e.target.files)} />
          </label>
        )}
      </div>
      <Button variant="electric" className="w-full" onClick={save} disabled={busy || uploading || !dirty}>
        {busy && <Loader2 className="animate-spin" />}
        {L("حفظ", "Save")}
      </Button>
    </section>
  );
}
