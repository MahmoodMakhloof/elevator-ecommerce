"use client";

/**
 * USED-MARKET — sell something (OLX-style, one screen) or edit it. Anyone
 * signed in can sell. Required: photos (1–10), category, title, description,
 * price (+ «قابل للتفاوض»), place (pre-filled from the account's country).
 * Optional under «تفاصيل إضافية»: condition, brand, model, year, quantity,
 * city, private documents (inspection certificate via /market/files).
 * A safety-category listing waits for admin review. Same file in frontend-trader.
 */
import { useEffect, useState } from "react";
import { assetUrl, usedApi, usedError, type GeoCountry, type GeoRegion } from "@/lib/used/api";
import { notify, usedRoutes, useUsedSession } from "@/lib/used/adapter";
import type { Eligibility, ListingInput, UsedCondition, UsedFile } from "@/lib/used/types";
import { ImagePlus, Paperclip, TriangleAlert, X } from "lucide-react";
import { BackToUsed, CONDITIONS, Chip, UsedFiles, UsedHeader, btn, card, input, textarea, useUsedCategories, useUsedCopy } from "./kit";

export function UsedListingForm({ editId }: { editId?: string | null }) {
  const c = useUsedCopy();
  const session = useUsedSession();
  const cats = useUsedCategories();
  const [elig, setElig] = useState<Eligibility | null>(null);
  const [countries, setCountries] = useState<GeoCountry[]>([]);
  const [regions, setRegions] = useState<GeoRegion[]>([]);
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(0);
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [negotiable, setNegotiable] = useState(false);
  const [countryCode, setCountryCode] = useState("EG");
  const [regionId, setRegionId] = useState("");
  const [city, setCity] = useState("");
  const [condition, setCondition] = useState<UsedCondition | "">("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [documents, setDocuments] = useState<UsedFile[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (session.loading) return;
    if (!session.requireSignIn()) return;
    usedApi.eligibility().then(setElig).catch(() => undefined);
    usedApi.countries().then(setCountries).catch(() => undefined);
    if (session.countryCode && !editId) setCountryCode(session.countryCode);
    if (editId) {
      usedApi
        .listing(editId)
        .then((l) => {
          setImages(l.images);
          setCategoryId(l.categoryId);
          setTitle(l.title);
          setDescription(l.description ?? "");
          setPrice(l.price != null ? String(l.price) : "");
          setNegotiable(l.priceMode === "NEGOTIABLE");
          setCountryCode(l.countryCode);
          setRegionId(l.regionId ?? "");
          setCity(l.city ?? "");
          setCondition(l.condition ?? "");
          setBrand(l.brand ?? "");
          setModel(l.model ?? "");
          setYear(l.year ? String(l.year) : "");
          setQuantity(String(l.quantity));
          setDocuments(l.documents);
        })
        .catch((err) => notify.err(usedError(err, c.L("تعذّر التحميل", "Could not load"))));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.loading, editId]);

  useEffect(() => {
    if (!countryCode) return;
    usedApi.regions(countryCode).then(setRegions).catch(() => setRegions([]));
  }, [countryCode]);

  const addImages = async (files: FileList | null) => {
    for (const f of Array.from(files ?? []).slice(0, 10 - images.length)) {
      setUploading((n) => n + 1);
      try {
        const r = await usedApi.uploadImage(f);
        setImages((p) => (p.length < 10 ? [...p, r.url] : p));
      } catch (err) {
        notify.err(usedError(err, c.L("تعذّر رفع الصورة", "Upload failed")));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };
  const addDocs = async (files: FileList | null) => {
    for (const f of Array.from(files ?? []).slice(0, 3 - documents.length)) {
      try {
        const r = await usedApi.uploadFile(f);
        setDocuments((p) => [...p, r]);
      } catch (err) {
        notify.err(usedError(err, c.L("تعذّر رفع الملف", "Upload failed")));
      }
    }
  };

  const category = cats.find((x) => x.id === categoryId) ?? null;
  const currency = countries.find((x) => x.code === countryCode)?.currency ?? "";
  const blocked = !editId && elig && !elig.canList;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!images.length) return notify.err(c.L("أضف صورة واحدة على الأقل.", "Add at least one photo."));
    if (!categoryId) return notify.err(c.L("اختر القسم.", "Choose a category."));
    const p = Number(price);
    if (!(p > 0)) return notify.err(c.L("أدخل السعر.", "Enter the price."));
    const body: ListingInput = {
      title: title.trim(),
      categoryId,
      description: description.trim(),
      price: p,
      priceMode: negotiable ? "NEGOTIABLE" : "FIXED",
      countryCode,
      regionId: regionId || null,
      city: city.trim() || null,
      condition: condition || null,
      brand: brand.trim() || null,
      model: model.trim() || null,
      year: year ? Number(year) : null,
      quantity: Math.max(1, Number(quantity) || 1),
      images,
      documents: documents.map((d) => d.url),
    };
    setSaving(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { countryCode: _c, ...patch } = body;
      const saved = editId ? await usedApi.update(editId, patch) : await usedApi.create(body);
      notify.ok(saved.status === "PENDING_REVIEW" ? c.L("أُرسل إعلانك لمراجعة الإدارة", "Sent for review") : c.L("نُشر إعلانك", "Published"));
      window.location.href = usedRoutes.listing(saved.id);
    } catch (err) {
      notify.err(usedError(err, c.L("تعذّر الحفظ", "Could not save")));
    } finally {
      setSaving(false);
    }
  };

  const label = "block text-sm font-medium";
  return (
    <form onSubmit={(e) => void submit(e)} className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <BackToUsed side="sell" />
      <UsedHeader title={editId ? c.L("تعديل الإعلان", "Edit listing") : c.L("اعرض قطعتك", "List your part")} />
      {blocked ? (
        <p role="alert" className="flex gap-2 rounded bg-danger-soft p-4 text-sm text-destructive">
          <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
          <span>
          {elig?.blockedBy === "SELLER_MUTED"
            ? c.L("حسابك موقوف عن النشر في سوق المستعمل.", "Your account cannot post in the used market.")
            : elig?.blockedBy === "USED_DAILY_CAP"
              ? c.L("بلغت حد الإعلانات الجديدة اليوم. حاول غدًا.", "You reached today's limit of new listings.")
              : c.L("بلغت الحد الأقصى للإعلانات النشطة. علّم إعلانًا قديمًا «مباع» أو احذفه.", "You reached the active-listing limit. Mark an old one sold or delete it.")}
          </span>
        </p>
      ) : null}

      <div className="space-y-2">
        <span className={label}>{c.L("الصور (1 إلى 10)", "Photos (1 to 10)")}</span>
        <div className="flex flex-wrap gap-2">
          {images.map((u, i) => (
            <div key={u} className="relative size-24">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={assetUrl(u)} alt="" className="size-full rounded-sm bg-surface-sunken object-cover" />
              <button
                type="button"
                aria-label={c.L("حذف الصورة", "Remove photo")}
                className="hit-44 absolute end-1 top-1 grid size-7 place-items-center rounded-full bg-card text-foreground shadow-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setImages((p) => p.filter((_, j) => j !== i))}
              >
                <X aria-hidden className="size-4" strokeWidth={1.75} />
              </button>
            </div>
          ))}
          {images.length < 10 ? (
            <label className="flex size-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border-[1.5px] border-dashed border-border-strong bg-card text-[13px] text-muted-foreground hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
              {uploading ? (
                <span className="size-full animate-pulse rounded-sm bg-surface-sunken motion-reduce:animate-none" aria-label={c.L("جارٍ رفع الصورة", "Uploading photo")} role="status" />
              ) : (
                <>
                  <ImagePlus aria-hidden className="size-6" strokeWidth={1.75} />
                  {c.L("أضف صورة", "Add photo")}
                </>
              )}
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => void addImages(e.target.files)} />
            </label>
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        <span className={label}>{c.L("القسم", "Category")}</span>
        <div className="flex flex-wrap gap-2">
          {cats.map((x) => (
            <Chip key={x.id} active={categoryId === x.id} onClick={() => setCategoryId(x.id)}>{c.cat(x)}</Chip>
          ))}
        </div>
        {category?.safetyCritical ? (
          <p className="rounded bg-signal-soft p-3 text-sm leading-relaxed text-signal-soft-foreground">
            {elig?.safetyPolicy === "BLOCK"
              ? c.L("لا يُسمح حاليًا بنشر إعلانات هذا القسم.", "This category cannot be listed at the moment.")
              : c.L("قسم قطع أمان: يُراجع الإعلان قبل نشره، ويُفضَّل إرفاق شهادة فحص في «تفاصيل إضافية».", "Safety category: Montra reviews it before it goes live; attaching an inspection certificate (extra details) helps.")}
          </p>
        ) : null}
      </div>

      <label className="block space-y-2">
        <span className={label}>{c.L("العنوان", "Title")}</span>
        <input className={input} required minLength={3} maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={c.L("مثال: ماكينة جير 6.5 حصان بحالة جيدة", "E.g. geared machine 6.5 HP, good condition")} />
      </label>
      <label className="block space-y-2">
        <span className={label}>{c.L("الوصف", "Description")}</span>
        <textarea className={textarea} required minLength={3} rows={4} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} />
        <span className="block text-[13px] text-muted-foreground">{c.L("لا تكتب رقمك: يظهر للمشتري عند ضغط «تواصل».", "Do not type your number: buyers get it with «Contact».")}</span>
      </label>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex-1 space-y-2">
          <span className={label}>{c.L("السعر", "Price")} {currency}</span>
          <input className={input} required dir="ltr" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} />
        </label>
        <label className="flex min-h-12 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="size-5 accent-action" checked={negotiable} onChange={(e) => setNegotiable(e.target.checked)} /> {c.L("قابل للتفاوض", "Negotiable")}
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <select className={input} value={countryCode} disabled={!!editId} onChange={(e) => { setCountryCode(e.target.value); setRegionId(""); }} aria-label={c.L("الدولة", "Country")}>
          {countries.map((x) => <option key={x.code} value={x.code}>{c.ar ? x.nameAr : x.nameEn}</option>)}
        </select>
        <select className={input} value={regionId} onChange={(e) => setRegionId(e.target.value)} aria-label={c.L("المنطقة", "Region")}>
          <option value="">{c.L("المنطقة", "Region")}</option>
          {regions.map((r) => <option key={r.id} value={r.id}>{c.ar ? r.nameAr : r.nameEn}</option>)}
        </select>
      </div>

      <details className={card}>
        <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium">{c.L("تفاصيل إضافية (اختياري)", "Extra details (optional)")}</summary>
        <div className="mt-3 space-y-4">
          <div className="flex flex-wrap gap-2">
            {CONDITIONS.map((x) => (
              <Chip key={x} active={condition === x} onClick={() => setCondition(condition === x ? "" : (x as UsedCondition))}>{c.condition(x)}</Chip>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input className={input} maxLength={80} value={brand} onChange={(e) => setBrand(e.target.value)} aria-label={c.L("الماركة", "Brand")} placeholder={c.L("الماركة", "Brand")} />
            <input className={input} maxLength={80} value={model} onChange={(e) => setModel(e.target.value)} aria-label={c.L("الموديل", "Model")} placeholder={c.L("الموديل", "Model")} />
            <input className={input} dir="ltr" inputMode="numeric" maxLength={4} value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} aria-label={c.L("سنة الصنع", "Year")} placeholder={c.L("سنة الصنع", "Year")} />
            <input className={input} dir="ltr" inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/\D/g, ""))} aria-label={c.L("الكمية", "Quantity")} placeholder={c.L("الكمية", "Quantity")} />
            <input className={input} maxLength={100} value={city} onChange={(e) => setCity(e.target.value)} aria-label={c.L("المدينة", "City")} placeholder={c.L("المدينة", "City")} />
          </div>
          <div className="space-y-2">
            <p className="text-[13px] leading-relaxed text-muted-foreground">{c.L("مستندات خاصة: شهادة فحص أو فاتورة (PDF أو صورة). لا تظهر إلا للإدارة وللمشترين بعد التواصل.", "Private documents: inspection certificate or invoice. Only Montra and buyers who contacted you see them.")}</p>
            <UsedFiles files={documents} />
            <div className="flex flex-wrap gap-2">
              {documents.length < 3 ? (
                <label className={`${btn.small} cursor-pointer focus-within:ring-2 focus-within:ring-ring`}>
                  <Paperclip aria-hidden strokeWidth={1.75} />
                  {c.L("أرفق مستندًا", "Attach a document")}
                  <input type="file" accept=".pdf,image/*" className="sr-only" onChange={(e) => void addDocs(e.target.files)} />
                </label>
              ) : null}
              {documents.length ? <button type="button" className={btn.ghost} onClick={() => setDocuments((d) => d.slice(0, -1))}>{c.L("حذف آخر مستند", "Remove last")}</button> : null}
            </div>
          </div>
        </div>
      </details>

      <button type="submit" className={`${btn.primary} w-full`} disabled={saving || uploading > 0 || !!blocked}>
        {editId ? c.L("حفظ التعديلات", "Save changes") : c.L("نشر الإعلان", "Publish")}
      </button>
    </form>
  );
}
