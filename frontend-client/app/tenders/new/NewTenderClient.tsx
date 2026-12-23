"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { readTenderDraft, type TenderPrefill } from "@/lib/projects/bom-tool";
import { useAuthStore } from "@/lib/store/auth.store";
import { tendersApi } from "@/lib/tenders/api";
import type { Country, Region } from "@/lib/market/types";
import { TenderServicePicker, canonicalService } from "@/lib/tenders/services";
import { ScaleFields, emptyScale, scaleBody } from "@/lib/tenders/trust";
import { type Fees, type TenderFile, type TenderItemInput, type TenderService } from "@/lib/tenders/types";
import { AttachmentsInput, apiError, useTenders } from "@/components/tenders/shared";

const inDays = (d: number) => {
  const t = new Date(Date.now() + d * 86_400_000);
  t.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T${pad(t.getHours())}:00`;
};

/** Create a tender (saved as a draft; the next screen pays the creation fee to publish it). */
export function NewTenderClient() {
  const { L, name, money } = useTenders();
  const router = useRouter();
  const search = useSearchParams();
  const { user, sessionState } = useAuthStore();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [services, setServices] = useState<TenderService[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState("");
  const [regions, setRegions] = useState<Region[]>([]);
  const [regionId, setRegionId] = useState("");
  const [deadline, setDeadline] = useState(inDays(7));
  const [siteVisitNote, setSiteVisitNote] = useState("");
  const [scale, setScale] = useState(emptyScale());
  const [files, setFiles] = useState<TenderFile[]>([]);
  const [items, setItems] = useState<TenderItemInput[]>([]);
  const [sourceProjectId, setSourceProjectId] = useState<string | undefined>();
  const [fees, setFees] = useState<Fees | null>(null);
  const [prefilling, setPrefilling] = useState(false);
  const [saving, setSaving] = useState(false);
  const prefilled = useRef(false);
  /** Editing a DRAFT / unpaid tender (`?edit=<id>`): PATCH /tenders/:id instead of POST. */
  const editId = search.get("edit");
  /** Region to restore once the edited tender's country has loaded its regions. */
  const pendingRegion = useRef<string | null>(null);
  const countryRef = useRef("");

  useEffect(() => {
    if (sessionState === "anonymous") {
      const q = search.toString();
      router.replace(`/login?redirect=${encodeURIComponent(`/tenders/new${q ? `?${q}` : ""}`)}`);
    }
  }, [sessionState, router, search]);

  useEffect(() => {
    apiClient
      .getCountries()
      .then((list) => {
        const enabled = list.filter((c) => c.isEnabled);
        setCountries(enabled);
        setCountryCode((cur) => cur || (enabled.find((c) => c.code === user?.countryCode) ?? enabled[0])?.code || "");
      })
      .catch(() => undefined);
  }, [user?.countryCode]);

  useEffect(() => {
    countryRef.current = countryCode;
    if (!countryCode) return;
    setRegionId(pendingRegion.current ?? "");
    pendingRegion.current = null;
    apiClient.getRegions(countryCode).then(setRegions).catch(() => setRegions([]));
    tendersApi.fees(countryCode).then(setFees).catch(() => setFees(null));
  }, [countryCode]);

  // Edit: load the owner's tender (only while it can still be edited).
  useEffect(() => {
    if (!user || !editId || prefilled.current) return;
    prefilled.current = true;
    setPrefilling(true);
    tendersApi
      .get(editId)
      .then((t) => {
        if (!t.canEdit) {
          toast.error(L("لم يعد تعديل هذه المناقصة ممكنًا", "This tender can no longer be edited"));
          router.replace(`/tenders/${t.id}`);
          return;
        }
        setTitle(t.title);
        setDescription(t.description ?? "");
        setServices([...new Set(t.services.map(canonicalService).filter((s): s is TenderService => !!s))]);
        // Same country as already selected: the country effect will not run again, so set the region now.
        if (countryRef.current === t.countryCode) setRegionId(t.region?.id ?? "");
        else pendingRegion.current = t.region?.id ?? null;
        setCountryCode(t.countryCode);
        const d = new Date(t.deadline);
        const pad = (n: number) => String(n).padStart(2, "0");
        setDeadline(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
        setSiteVisitNote(t.siteVisitNote ?? "");
        setScale(emptyScale(t.scale));
        setFiles(t.files);
        setItems(t.items.map((i) => ({ itemId: i.itemId ?? undefined, name: i.name, specs: i.specs ?? undefined, quantity: i.quantity, unit: i.unit ?? undefined })));
      })
      .catch((err) => toast.error(apiError(err, L("تعذّر تحميل المناقصة", "Could not load the tender"))))
      .finally(() => setPrefilling(false));
  }, [user, editId, router, L]);

  // Hand-over from the BOM tool: a saved project, or a draft kept in this tab.
  useEffect(() => {
    if (!user || prefilled.current) return;
    const fromProject = search.get("fromProject");
    const fromDraft = search.get("fromDraft");
    if (!fromProject && !fromDraft) return;
    prefilled.current = true;
    const apply = async (p: TenderPrefill | null) => {
      if (!p) return;
      setTitle(p.title ?? "");
      setDescription(p.description ?? "");
      setServices([...new Set((p.services ?? []).map(canonicalService).filter((s): s is TenderService => !!s))]);
      setItems((p.items ?? []).map((i) => ({ itemId: i.itemId, name: i.name, specs: i.specs, quantity: i.quantity, unit: i.unit })));
      setSourceProjectId(p.sourceProjectId);
      let attachments: TenderFile[] = p.attachments ?? [];
      if (!attachments.length && p.bomExcel) {
        try {
          attachments = [await tendersApi.uploadFromApi(p.bomExcel.downloadPath, p.bomExcel.name, p.bomExcel.mime)];
        } catch {
          /* the customer can attach it by hand */
        }
      }
      setFiles(attachments);
    };
    setPrefilling(true);
    (fromProject ? apiClient.getTenderPrefill(fromProject) : Promise.resolve(readTenderDraft(fromDraft)))
      .then(apply)
      .catch((err) => toast.error(apiError(err, L("تعذّر تحميل بيانات المشروع", "Could not load the project"))))
      .finally(() => setPrefilling(false));
  }, [user, search, L]);

  const setItem = (i: number, patch: Partial<TenderItemInput>) => setItems((cur) => cur.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!services.length) {
      toast.error(L("اختر خدمة واحدة على الأقل", "Choose at least one service"));
      return;
    }
    setSaving(true);
    try {
      const body = {
        title: title.trim(),
        description: description.trim() || undefined,
        services,
        countryCode,
        regionId: regionId || undefined,
        deadline: new Date(deadline).toISOString(),
        siteVisitNote: siteVisitNote.trim() || undefined,
        ...scaleBody(scale),
        attachments: files,
        items: items.filter((i) => i.name.trim() && i.quantity > 0),
      };
      const t = editId ? await tendersApi.update(editId, body) : await tendersApi.create({ ...body, sourceProjectId });
      router.push(`/tenders/${t.id}`);
    } catch (err) {
      toast.error(apiError(err, L("تعذّر حفظ المناقصة", "Could not save the tender")));
      setSaving(false);
    }
  };

  return (
    <form data-v2 onSubmit={submit} className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 lg:py-10">
      <div className="flex flex-col gap-2">
        <h1 className="m-0 text-2xl font-bold leading-[1.35]">{editId ? L("تعديل المناقصة", "Edit the tender") : L("مناقصة جديدة", "New tender")}</h1>
        <p className="m-0 text-sm leading-relaxed text-muted-foreground">
          {L(
            "اكتب المطلوب وأرفق ملفاتك بأي صيغة (جدول كميات، مخططات، صور). تُحفظ المناقصة مسودة لتراجعها، ثم تنشرها للشركات الموثّقة.",
            "Describe the job and attach your files in any format (bill of quantities, drawings, photos). The tender is saved as a draft for you to review, then you publish it to verified companies.",
          )}
        </p>
        {prefilling && <span aria-busy className="skeleton mt-2 block h-5 w-40 rounded-xs" />}
      </div>

      <section className="flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1">
        <div className="flex flex-col gap-2">
          <Label htmlFor="t-title">{L("اسم المشروع", "Project name")}</Label>
          <Input id="t-title" required minLength={3} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="t-desc">{L("الوصف", "Description")}</Label>
          <Textarea id="t-desc" rows={6} maxLength={10000} value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder={L("عدد المصاعد، عدد الأدوار، الحمولة، السرعة، نوع المبنى، أي متطلبات خاصة…", "Number of elevators, floors, load, speed, building type, special requirements…")} />
          <p className="m-0 text-xs text-muted-foreground">{L("لا تكتب أرقام هاتف: تُخفى عن الشركات، وتظهر بياناتك للشركة الفائزة فقط بعد الترسية.", "Do not type phone numbers: they are hidden; your contact goes to the winner only after the award.")}</p>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{L("الخدمات المطلوبة", "Services wanted")}</legend>
          <TenderServicePicker countryCode={countryCode} value={services} onChange={setServices} />
          {services.includes("SUPPLY") && (
            <p className="m-0 text-xs text-muted-foreground">{L("مناقصات التوريد تصل أيضًا إلى تجار قطع الغيار الموثّقين.", "Supply tenders also reach verified parts traders.")}</p>
          )}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="t-country">{L("الدولة", "Country")}</Label>
            <select id="t-country" className="focus-ring h-12 w-full rounded-md border border-border-strong bg-card px-3 text-[15px]" value={countryCode} onChange={(e) => setCountryCode(e.target.value)} required>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>{name(c)}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="t-region">{L("المنطقة / المحافظة", "Region")}</Label>
            <select id="t-region" className="focus-ring h-12 w-full rounded-md border border-border-strong bg-card px-3 text-[15px]" value={regionId} onChange={(e) => setRegionId(e.target.value)}>
              <option value="">{L("غير محددة", "Any")}</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>{name(r)}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="t-deadline">{L("آخر موعد لتقديم العروض", "Bid deadline")}</Label>
            <Input id="t-deadline" type="datetime-local" required value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="t-visit">{L("معاينة الموقع (اختياري)", "Site visit (optional)")}</Label>
            <Input id="t-visit" maxLength={2000} value={siteVisitNote} onChange={(e) => setSiteVisitNote(e.target.value)}
              placeholder={L("مثال: المعاينة متاحة السبت والأحد صباحًا", "e.g. visits on Saturday and Sunday mornings")} />
          </div>
        </div>
        <ScaleFields value={scale} onChange={setScale} currency={fees?.currency} />
      </section>

      <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
        <h2 className="m-0 text-base font-bold">{L("المرفقات", "Attachments")}</h2>
        <AttachmentsInput value={files} onChange={setFiles} />
      </section>

      <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-base font-bold">{L("البنود (اختياري)", "Lines (optional)")}</h2>
          <button type="button" onClick={() => setItems((c) => [...c, { name: "", quantity: 1, unit: "" }])} className="focus-ring press flex h-11 items-center gap-2 rounded-md border-[1.5px] border-border-strong bg-card px-4 text-sm font-semibold">
            <Plus aria-hidden className="size-5" strokeWidth={1.75} />
            {L("بند", "Line")}
          </button>
        </div>
        {items.length === 0 && <p className="text-sm text-muted-foreground">{L("يمكنك الاكتفاء بالوصف والمرفقات.", "The description and attachments are enough.")}</p>}
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-[1fr_5rem_5rem_44px] items-center gap-2">
            <Input aria-label={L("البند", "Item")} value={it.name} maxLength={300} onChange={(e) => setItem(i, { name: e.target.value })} placeholder={L("البند", "Item")} />
            <Input aria-label={L("الكمية", "Qty")} type="number" min={0.001} step="any" value={it.quantity} onChange={(e) => setItem(i, { quantity: Number(e.target.value) })} />
            <Input aria-label={L("الوحدة", "Unit")} value={it.unit ?? ""} maxLength={30} onChange={(e) => setItem(i, { unit: e.target.value })} placeholder={L("الوحدة", "Unit")} />
            <button type="button" aria-label={L("حذف", "Remove")} onClick={() => setItems((c) => c.filter((_, j) => j !== i))} className="focus-ring grid size-11 place-items-center rounded-md text-muted-foreground hover:text-destructive">
              <Trash2 aria-hidden className="size-5" strokeWidth={1.75} />
            </button>
          </div>
        ))}
      </section>

      <div className="flex flex-col gap-3 max-lg:sticky max-lg:bottom-0 max-lg:-mx-4 max-lg:bg-card max-lg:px-4 max-lg:pb-[max(16px,env(safe-area-inset-bottom))] max-lg:pt-3 max-lg:shadow-2">
      {fees && (
        <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">
          {!fees.enabled
            ? L("المناقصات غير متاحة في هذه الدولة بعد.", "Tenders are not available in this country yet.")
            : fees.creationFee
              ? L(`رسوم الإنشاء: ${money(fees.creationFee, fees.currency ?? "EGP", fees.currencyDecimals)} — تُرد إلى محفظتك إذا انتهت المناقصة دون عروض، أو ألغيتها قبل انضمام أي شركة.`,
                  `Creation fee: ${money(fees.creationFee, fees.currency ?? "EGP", fees.currencyDecimals)} — refunded to your wallet if no bids arrive, or if you cancel before any company joins.`)
              : L("إنشاء المناقصة مجاني حاليًا.", "Creating a tender is free for now.")}
        </p>
      )}

      <button type="submit" disabled={saving || !countryCode || fees?.enabled === false} className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60">
        {saving && <Loader2 aria-hidden className="size-5 animate-spin" />}
        {L("احفظ وتابع للنشر", "Save and continue to publish")}
      </button>
      </div>
    </form>
  );
}
