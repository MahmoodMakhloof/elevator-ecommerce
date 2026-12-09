"use client";

/**
 * The concierge request form, shared by the call-logging page (source PHONE) and the WhatsApp
 * inbox dialog «افتح طلب» (source WHATSAPP, phone + photos + voice from the chat). Both post to
 * POST /admin/concierge/requests, which runs the SAME createRequest path as the customer apps.
 */
import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { apiClient, type ConciergeLookup, type ConciergeResult, type WhatsAppMessage } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";

const CHANNELS: Array<[string, string]> = [
  ["", "تلقائي (حسب المصدر)"],
  ["WHATSAPP", "واتساب"],
  ["PHONE", "مكالمة"],
  ["ADS", "إعلان"],
  ["SEO", "بحث جوجل"],
  ["REFERRAL", "ترشيح"],
  ["QR", "QR"],
  ["DIRECT", "مباشر"],
  ["OTHER", "أخرى"],
];

interface Line {
  name: string;
  quantity: string;
  brand: string;
  partNumber: string;
}
const emptyLine = (): Line => ({ name: "", quantity: "1", brand: "", partNumber: "" });
const NOTIFY_WHY: Record<string, string> = {
  NOT_REQUESTED: "لم يُطلب الإرسال",
  WHATSAPP_DISABLED: "واتساب غير مفعّل",
  NO_TEMPLATE: "قالب الرسالة غير مضبوط",
  FAILED: "فشل الإرسال",
};

export function ConciergeForm({
  source,
  initialPhone = "",
  conversationId,
  mediaMessages = [],
  onDone,
}: {
  source: "WHATSAPP" | "PHONE";
  initialPhone?: string;
  conversationId?: string;
  /** Photos / voice notes of the chat the admin can pick from. */
  mediaMessages?: WhatsAppMessage[];
  onDone?: (r: ConciergeResult) => void;
}) {
  const countries = useCountries();
  const [phone, setPhone] = useState(initialPhone);
  const [countryCode, setCountryCode] = useState("EG");
  const [regions, setRegions] = useState<Array<{ id: string; nameAr?: string; nameEn?: string }>>([]);
  const [regionId, setRegionId] = useState("");
  const [name, setName] = useState("");
  const [locale, setLocale] = useState<"ar" | "en">("ar");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [description, setDescription] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [channel, setChannel] = useState("");
  const [campaign, setCampaign] = useState("");
  const [notify, setNotify] = useState(true);
  const [who, setWho] = useState<ConciergeLookup | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ConciergeResult | null>(null);

  useEffect(() => {
    let alive = true;
    apiClient
      .getCountryRegions(countryCode)
      .then((r: unknown) => alive && setRegions(Array.isArray(r) ? (r as typeof regions) : []))
      .catch(() => alive && setRegions([]));
    setRegionId("");
    return () => {
      alive = false;
    };
  }, [countryCode]);

  // «عميل جديد» / «عنده حساب»: looked up once the number looks complete.
  useEffect(() => {
    setWho(null);
    if (phone.replace(/\D/g, "").length < 8) return;
    let alive = true;
    const t = setTimeout(() => {
      apiClient.conciergeLookup(phone, countryCode).then((w) => alive && setWho(w)).catch(() => undefined);
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [phone, countryCode]);

  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const ready = useMemo(() => phone.trim().length >= 7 && lines.some((l) => l.name.trim()), [phone, lines]);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await apiClient.conciergeCreate({
        source,
        phone: phone.trim(),
        countryCode,
        locale,
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(regionId ? { regionId } : {}),
        lines: lines
          .filter((l) => l.name.trim())
          .map((l) => ({
            name: l.name.trim(),
            quantity: Math.max(1, Number(l.quantity) || 1),
            ...(l.brand.trim() ? { brand: l.brand.trim() } : {}),
            ...(l.partNumber.trim() ? { partNumber: l.partNumber.trim() } : {}),
          })),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(conversationId ? { conversationId } : {}),
        ...(picked.length ? { mediaMessageIds: picked } : {}),
        ...(channel ? { channel } : {}),
        ...(campaign.trim() ? { campaign: campaign.trim() } : {}),
        notify,
      });
      setResult(r);
      toast.success(`تم فتح الطلب ${r.request.reference ?? ""}`);
      onDone?.(r);
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="space-y-3 text-sm">
        <p className="font-semibold">تم فتح الطلب {result.request.reference ?? ""} — {result.request.title}</p>
        <p className="text-muted-foreground">
          {result.customer.created ? "اتعمل حساب جديد للعميل برقمه." : "الطلب اتفتح على حساب العميل الموجود."}{" "}
          {result.notified.sent
            ? "اتبعتله رابط المتابعة على واتساب."
            : `ما اتبعتش رابط على واتساب: ${NOTIFY_WHY[result.notified.reason] ?? result.notified.reason}.`}
        </p>
        {result.trackingUrl && !result.notified.sent && (
          <div className="flex items-center gap-2">
            <Input readOnly dir="ltr" value={result.trackingUrl} onFocus={(e) => e.currentTarget.select()} />
            <Button type="button" variant="outline" onClick={() => void navigator.clipboard?.writeText(result.trackingUrl!)}>نسخ</Button>
          </div>
        )}
        {!!result.skippedMedia?.length && <p className="text-warning">اتخطّينا {result.skippedMedia.length} ملف (غير صالح أو كبير).</p>}
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready && !busy) void submit(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="cc-phone">رقم العميل</Label>
          <Input id="cc-phone" dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01012345678" />
          {who && (
            <p className="text-xs text-muted-foreground">
              {!who.exists ? "عميل جديد — هنفتحله حساب برقمه." : who.shadow ? `حساب اتفتح قبل كده بدون تسجيل دخول (${who.requests} طلب).` : `عنده حساب${who.name ? `: ${who.name}` : ""} (${who.requests} طلب).`}
            </p>
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor="cc-country">الدولة</Label>
          <CountrySelect id="cc-country" value={countryCode} onChange={setCountryCode} countries={countries} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="cc-region">المحافظة / المنطقة</Label>
          <select id="cc-region" value={regionId} onChange={(e) => setRegionId(e.target.value)} className="flex h-10 w-full rounded border border-input bg-card px-3 text-sm">
            <option value="">—</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>{r.nameAr || r.nameEn}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="cc-name">اسم العميل (اختياري)</Label>
          <Input id="cc-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      </div>

      <div className="space-y-2">
        <Label>الأصناف المطلوبة</Label>
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-12 gap-2">
            <Input className="col-span-12 sm:col-span-5" placeholder="اسم القطعة" value={l.name} onChange={(e) => setLine(i, { name: e.target.value })} aria-label={`صنف ${i + 1}`} />
            <Input className="col-span-3 sm:col-span-1" inputMode="numeric" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} aria-label="الكمية" />
            <Input className="col-span-4 sm:col-span-3" placeholder="الماركة" value={l.brand} onChange={(e) => setLine(i, { brand: e.target.value })} />
            <Input className="col-span-4 sm:col-span-2" dir="ltr" placeholder="رقم القطعة" value={l.partNumber} onChange={(e) => setLine(i, { partNumber: e.target.value })} />
            <Button type="button" variant="ghost" size="icon" className="col-span-1" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))} aria-label="حذف الصنف">
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        {lines.length < 10 && (
          <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
            <Plus className="h-4 w-4" /> صنف آخر
          </Button>
        )}
      </div>

      <div className="space-y-1">
        <Label htmlFor="cc-desc">ملاحظات (اختياري)</Label>
        <Textarea id="cc-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>

      {mediaMessages.length > 0 && (
        <div className="space-y-2">
          <Label>صور وتسجيلات من المحادثة</Label>
          <div className="flex flex-wrap gap-2">
            {mediaMessages.map((m) => {
              const on = picked.includes(m.id);
              return (
                <label key={m.id} className={`flex cursor-pointer flex-col gap-1 rounded border p-1.5 text-xs ${on ? "border-primary bg-primary/5" : "border-border"}`}>
                  <span className="flex items-center gap-1">
                    <input type="checkbox" checked={on} onChange={() => setPicked((p) => (on ? p.filter((x) => x !== m.id) : [...p, m.id]))} />
                    {m.media?.kind === "VOICE" ? "تسجيل صوتي" : "صورة"}
                  </span>
                  {m.media?.kind === "IMAGE" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.media.url} alt="" className="h-16 w-16 rounded object-cover" />
                  ) : (
                    m.media && <audio controls preload="none" src={m.media.url} className="h-8 w-40" />
                  )}
                </label>
              );
            })}
          </div>
        </div>
      )}

      <details className="rounded border p-3 text-sm">
        <summary className="cursor-pointer font-medium">المصدر والحملة (اختياري)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="cc-channel">القناة</Label>
            <select id="cc-channel" value={channel} onChange={(e) => setChannel(e.target.value)} className="flex h-10 w-full rounded border border-input bg-card px-3 text-sm">
              {CHANNELS.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="cc-camp">الحملة</Label>
            <Input id="cc-camp" dir="ltr" value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="spring_sale" />
          </div>
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-sm">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> ابعت رابط المتابعة للعميل على واتساب
          </label>
          <label className="flex items-center gap-1.5">
            لغة العميل
            <select value={locale} onChange={(e) => setLocale(e.target.value as "ar" | "en")} className="h-8 rounded border border-input bg-card px-2 text-sm">
              <option value="ar">عربي</option>
              <option value="en">English</option>
            </select>
          </label>
        </div>
        <Button type="submit" disabled={!ready || busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} افتح الطلب
        </Button>
      </div>
    </form>
  );
}
