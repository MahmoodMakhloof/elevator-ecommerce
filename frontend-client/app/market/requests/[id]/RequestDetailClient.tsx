"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { BadgeCheck, CalendarPlus, Clock, Globe2, Loader2, MessageCircle, Pencil, Phone, RefreshCw, Share2, ShieldCheck, Truck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Stars } from "@/components/trust/Stars";
import { RateTrader } from "@/components/market/RateTrader";
import { ReportButton } from "@/components/market/ReportButton";
import { ContactHint } from "@/components/market/ContactHint";
import { CompareOffersTable, OfferLinesTable, RequestLinesTable, useCoverageLabel } from "@/components/market/QuoteLines";
import { MarketFileList } from "@/components/market/MarketFiles";
import { DealCard } from "@/components/market/DealCard";
import { Alternatives } from "@/components/market/Alternatives";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiError, flag, useMarket } from "@/components/market/shared";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { PartOffer, PartRequestDetail, TraderContact } from "@/lib/market/types";
import { StatusBadge } from "../MyRequestsClient";

const POLL_MS = 30_000;

/** Ratings open a while after the contact reveal (server: MARKET_RATING_MIN_DELAY_HOURS). */
function rateLater(o: PartOffer): boolean {
  if (!o.contactedAt) return true; // contacted just now
  return !!o.rateableAt && new Date(o.rateableAt).getTime() > Date.now();
}

/**
 * One request and every offer on it, cheapest first. "Contact" reveals the
 * trader's phone and WhatsApp (and is how Montra knows who won the deal).
 */
export function RequestDetailClient() {
  const { L, money, place, ago } = useMarket();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [req, setReq] = useState<PartRequestDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contact, setContact] = useState<{ offer: PartOffer; data: TraderContact } | null>(null);
  const [revealing, setRevealing] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ title: string; description: string; brand: string; quantity: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [comparing, setComparing] = useState(false);
  // How many traders the request reached, passed once by the form right after sending.
  const [sentTo, setSentTo] = useState<number | null>(null);
  const coverageLabel = useCoverageLabel();

  const load = useCallback(async () => {
    try {
      setReq(await apiClient.getMyPartRequest(id));
    } catch (err) {
      setError(apiError(err, L("تعذّر تحميل الطلب", "Could not load the request")));
    }
  }, [id, L]);

  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get("sent"));
    if (Number.isFinite(n) && n > 0) setSentTo(n);
  }, []);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=/market/requests/${id}`);
  }, [sessionState, router, id]);

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user, load]);

  // New offers arrive while the customer watches.
  useEffect(() => {
    if (req?.status !== "OPEN") return;
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [req?.status, load]);

  const reveal = async (offer: PartOffer) => {
    setRevealing(offer.id);
    try {
      const data = await apiClient.revealOfferContact(offer.id);
      setContact({ offer, data });
      // The reveal returns the offer text unmasked (phones in the note were hidden until now).
      const unmasked = {
        contacted: true,
        contactMasked: false,
        ...(data.note !== undefined ? { note: data.note } : {}),
        ...(data.origin !== undefined ? { origin: data.origin } : {}),
        ...(data.options ? { options: data.options } : {}),
        ...(data.lineItems !== undefined ? { lineItems: data.lineItems } : {}),
        ...(data.attachment !== undefined ? { attachment: data.attachment } : {}),
      };
      setReq((r) => (r ? { ...r, offers: r.offers.map((o) => (o.id === offer.id ? { ...o, ...unmasked, contactedAt: o.contactedAt ?? new Date().toISOString() } : o)) } : r));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر جلب بيانات التاجر", "Could not get the trader's details")));
    } finally {
      setRevealing(null);
    }
  };

  const close = async (how: "close" | "cancel") => {
    try {
      await apiClient.closePartRequest(id, how);
      await load();
      toast.success(how === "close" ? L("تم إغلاق الطلب", "Request closed") : L("تم إلغاء الطلب", "Request cancelled"));
    } catch (err) {
      toast.error(apiError(err, L("حدث خطأ", "Something went wrong")));
    }
  };

  const extend = async () => {
    setBusy(true);
    try {
      await apiClient.extendPartRequest(id);
      await load();
      toast.success(L("تم تمديد الطلب", "Request extended"));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر تمديد الطلب", "Could not extend the request")));
    } finally {
      setBusy(false);
    }
  };

  const repost = async () => {
    setBusy(true);
    try {
      const created = await apiClient.repostPartRequest(id);
      toast.success(
        created.tradersNotified > 0
          ? L(`تمت إعادة النشر وإرساله إلى ${created.tradersNotified} تاجر`, `Reposted and sent to ${created.tradersNotified} traders`)
          : L("تمت إعادة نشر الطلب", "Request reposted"),
      );
      router.push(`/market/requests/${created.id}`);
    } catch (err) {
      toast.error(apiError(err, L("تعذّر إعادة النشر", "Could not repost")));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      setReq(
        await apiClient.updatePartRequest(id, {
          title: editing.title.trim(),
          description: editing.description.trim(),
          brand: editing.brand.trim(),
          quantity: editing.quantity,
        }),
      );
      setEditing(null);
      toast.success(L("تم حفظ التعديلات", "Changes saved"));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر حفظ التعديلات", "Could not save the changes")));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p className="mx-auto max-w-3xl px-4 py-10 text-destructive">{error}</p>;
  if (!req) return <Loader2 className="mx-auto my-16 size-6 animate-spin text-muted-foreground" />;

  const cur = req.country.currency;
  const dec = req.country.currencyDecimals;
  const active = req.offers.filter((o) => o.status === "ACTIVE");
  const best = active[0]?.id;
  const lines = req.lines ?? [];
  const multi = lines.length > 1;

  // Public-safe teaser link (/market/r/:id shows reference, category, country, offer count only).
  const shareRequest = async () => {
    const url = `${window.location.origin}/market/r/${req.id}`;
    const text = L(`ساعدني في العثور على هذه القطعة على مونترا (${req.reference})`, `Help me find this part on Montra (${req.reference})`);
    try {
      if (navigator.share) {
        await navigator.share({ title: req.title, text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success(L("تم نسخ رابط الطلب", "Request link copied"));
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") toast.error(L("تعذّرت مشاركة الرابط", "Could not share the link"));
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link href="/market/requests" className="text-sm text-muted-foreground hover:underline">
            {L("→ كل الطلبات", "← All requests")}
          </Link>
          <h1 className="text-2xl font-bold">{req.title}</h1>
          <p className="text-sm text-muted-foreground">
            {req.reference} · {flag(req.countryCode)} {place(req)} · {ago(req.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void shareRequest()}>
            <Share2 className="h-4 w-4" />
            {L("شارك الطلب", "Share request")}
          </Button>
          <StatusBadge status={req.status} />
        </div>
      </div>

      <Card className="flex flex-wrap gap-4 p-4">
        {req.images?.map((src) => (
          <a key={src} href={src} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="size-20 rounded-md object-cover" />
          </a>
        ))}
        <div className="min-w-0 flex-1 space-y-2 text-sm">
          {req.description && <p className="whitespace-pre-line">{req.description}</p>}
          {req.voiceNoteUrl && <audio controls src={req.voiceNoteUrl} className="h-10 max-w-full" />}
          <div className="flex flex-wrap gap-2">
            {req.brand && <Badge variant="outline">{req.brand}</Badge>}
            {req.quantity > 1 && <Badge variant="outline">{L(`الكمية ${req.quantity}`, `Qty ${req.quantity}`)}</Badge>}
            {req.specs?.horsepower && <Badge variant="outline">{req.specs.horsepower} HP</Badge>}
            {req.specs?.speed && <Badge variant="outline">{req.specs.speed}</Badge>}
            {req.specs?.agentOnly && <Badge variant="outline">{L("وكيل فقط", "Agent only")}</Badge>}
            {req.specs?.withInstallation && <Badge variant="outline">{L("مع التركيب", "With installation")}</Badge>}
          </div>
          {multi && <RequestLinesTable lines={lines} />}
          {!!req.attachments?.length && <MarketFileList files={req.attachments} />}
        </div>
      </Card>

      {/* «هل اشتريت؟ ممّن؟ وبكم تقريبًا؟» after a contact reveal (deal confirmation). */}
      <DealCard req={req} onAnswered={() => void load()} />

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">
            {L(`عروض الأسعار (${active.length})`, `Offers (${active.length})`)}
          </h2>
          {req.status === "OPEN" && (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-2 animate-pulse rounded-full bg-success" />
              {L("يتم التحديث تلقائياً", "Updating live")}
            </span>
          )}
        </div>

        {multi && active.length > 1 && (
          <div className="space-y-2">
            <Button variant="outline" size="sm" onClick={() => setComparing((v) => !v)} aria-expanded={comparing}>
              {comparing ? L("إخفاء المقارنة", "Hide comparison") : L("قارن العروض بندًا بندًا", "Compare offers line by line")}
            </Button>
            {comparing && <CompareOffersTable offers={active} lines={lines} decimals={dec} />}
          </div>
        )}

        {req.offers.length === 0 && req.status === "OPEN" && (
          <Card className="space-y-3 p-6 text-sm">
            <p className="font-semibold text-foreground">
              {sentTo
                ? L(`طلبك وصل لـ ${sentTo} تاجر`, `Your request reached ${sentTo} traders`)
                : L("أرسلنا طلبك للتجار", "Your request went out to traders")}
            </p>
            <ol className="list-decimal space-y-1.5 ps-5 text-muted-foreground">
              <li>{L("التجار بيراجعوا طلبك ويبعتوا أسعارهم — عادةً خلال دقائق.", "Traders review your request and send their prices, usually within minutes.")}</li>
              <li>{L("هنبلغك على واتساب وبإشعار أول ما يوصل أول عرض، وهتلاقي العروض هنا.", "We notify you on WhatsApp and by notification as soon as the first offer arrives; offers also appear here.")}</li>
              <li>
                {L("الطلب مفتوح لحد ", "The request stays open until ")}
                {new Date(req.expiresAt).toLocaleDateString()}
                {L(". بعد ما تقارن العروض تقدر تكشف رقم التاجر وتتواصل معاه.", ". After comparing the offers you can reveal the trader's number and contact them.")}
              </li>
            </ol>
            <Link href="/market/requests" className="inline-block text-electric underline-offset-4 hover:underline">
              {L("شوف كل طلباتي", "See all my requests")}
            </Link>
          </Card>
        )}

        {req.offers.map((o) => {
          const expired = o.status !== "ACTIVE";
          return (
            <Card key={o.id} className={`space-y-3 p-4 ${o.id === best ? "border-electric ring-1 ring-electric/30" : ""} ${expired ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 font-semibold">
                    {o.trader.companyName}
                    {o.trader.isVerified && <BadgeCheck className="size-4 text-success" aria-label={L("تاجر موثّق", "Verified trader")} />}
                    {o.trader.countryCode !== req.countryCode && (
                      <span className="inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
                        <Globe2 className="size-3" /> {flag(o.trader.countryCode)}
                      </span>
                    )}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {o.trader.rating > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Stars value={o.trader.rating} />
                        {o.trader.ratingCount ? <span>({o.trader.ratingCount})</span> : null}
                      </span>
                    )}
                    <span>{ago(o.createdAt)}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {o.id === best && <Badge variant="success">{multi ? L("أقل إجمالي", "Lowest total") : L("أقل سعر", "Best price")}</Badge>}
                  {o.subscriber && <Badge variant="electric">{L("تاجر مشترك", "Subscribed trader")}</Badge>}
                  {!!o.trader.confirmedDeals && (
                    <Badge variant="success">{L(`${o.trader.confirmedDeals} صفقات مؤكدة`, `${o.trader.confirmedDeals} confirmed deals`)}</Badge>
                  )}
                  {!!o.marketHints?.length && (
                    <Badge variant="secondary" title={L(`بناءً على ${o.marketHints[0].count} سعرًا في السوق`, `Based on ${o.marketHints[0].count} market prices`)}>
                      {L("السعر قريب من متوسط السوق", "Close to the market average")}
                    </Badge>
                  )}
                  {coverageLabel(o) && <Badge variant={o.coverage?.full ? "success" : "warning"}>{coverageLabel(o)}</Badge>}
                  {o.priceUpdatedAt && (
                    <Badge variant="warning" title={new Date(o.priceUpdatedAt).toLocaleString()}>
                      {L("السعر محدَّث", "Price updated")}
                      {o.previousMinPrice != null && (
                        <span className="ms-1 font-normal">
                          · {L("كان", "was")} <s>{money(o.previousMinPrice, o.currency, dec)}</s>
                        </span>
                      )}
                    </Badge>
                  )}
                </div>
                {expired && <Badge variant="outline">{L("انتهت صلاحيته", "Expired")}</Badge>}
              </div>

              {o.lineItems && lines.length ? (
                <OfferLinesTable offer={o} lines={lines} decimals={dec} />
              ) : (
                // Older offers (legacy per-offer «options») read as one price: the total.
                <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                  <span>{L("السعر", "Price")}</span>
                  <span className="font-bold">{money(o.total ?? Number(o.minPrice), o.currency, dec)}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {o.isAgent !== null && (
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="size-3.5" />
                    {o.isAgent ? L("وكيل", "Authorised agent") : L("غير وكيل", "Not agent")}
                  </span>
                )}
                {o.origin && <span>{L("المنشأ:", "Origin:")} {o.origin}</span>}
                {o.warrantyMonths != null && o.warrantyMonths > 0 && (
                  <span>{L(`ضمان ${o.warrantyMonths} شهر`, `${o.warrantyMonths}-month warranty`)}</span>
                )}
                {o.deliveryDays != null && (
                  <span className="flex items-center gap-1">
                    <Truck className="size-3.5" />
                    {o.deliveryDays === 0 ? L("متوفر فوراً", "Available now") : L(`التسليم خلال ${o.deliveryDays} يوم`, `Delivery in ${o.deliveryDays} days`)}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Clock className="size-3.5" />
                  {L("صالح حتى", "Valid until")} {new Date(o.validUntil).toLocaleString()}
                </span>
              </div>
              {o.note && <p className="whitespace-pre-line rounded-md bg-muted/50 p-2 text-sm">{o.note}</p>}
              {o.attachment && <MarketFileList files={[o.attachment]} />}
              {o.contactMasked && (
                <p className="text-xs text-muted-foreground">
                  {L("أخفينا بيانات التواصل المكتوبة في العرض. اضغط «تواصل مع التاجر» لتظهر.", "Contact details typed in the offer are hidden. Tap “Contact the trader” to see them.")}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button variant={o.id === best ? "electric" : "outline"} disabled={revealing === o.id} onClick={() => void reveal(o)}>
                  {revealing === o.id ? <Loader2 className="animate-spin" /> : <Phone />}
                  {o.contacted ? L("بيانات التواصل", "Contact details") : L("تواصل مع التاجر", "Contact the trader")}
                </Button>
                {o.contacted && !o.myReview && (
                  <span className="text-xs text-muted-foreground">{L("اشتريت منه؟ قيّمه من بيانات التواصل.", "Bought from them? Rate them in contact details.")}</span>
                )}
                {o.myReview && <Stars value={o.myReview.rating} />}
                {o.myReview && o.confirmedDeal && <Badge variant="success">{L("صفقة مؤكدة", "Confirmed deal")}</Badge>}
                <ReportButton offerId={o.id} traderName={o.trader.companyName} />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Store link + used listings (alternatives / no-response rescue). */}
      <Alternatives req={req} />

      {req.status === "EXPIRED" && req.offers.length === 0 && (
        <Card className="space-y-2 border-amber-300 p-4 text-sm">
          <p className="font-semibold">{L("انتهت مدة طلبك دون عروض", "Your request expired without offers")}</p>
          <p className="text-muted-foreground">
            {L(
              "أعد نشره ليصل إلى التجار من جديد، ويُفضَّل اختيار القسم وإضافة صورة واضحة.",
              "Repost it to reach traders again; choosing a category and adding a clear photo helps.",
            )}
          </p>
        </Card>
      )}

      {(req.canEdit || req.canExtend || req.canRepost) && (
        <div className="flex flex-wrap gap-3">
          {req.canEdit && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                setEditing({ title: req.title, description: req.description ?? "", brand: req.brand ?? "", quantity: req.quantity })
              }
            >
              <Pencil /> {L("تعديل التفاصيل", "Edit details")}
            </Button>
          )}
          {req.canExtend && (
            <Button variant="outline" disabled={busy} onClick={() => void extend()}>
              <CalendarPlus /> {req.status === "OPEN" ? L("تمديد المدة (مرة واحدة)", "Extend (once)") : L("إعادة فتح الطلب", "Reopen the request")}
            </Button>
          )}
          {req.canRepost && (
            <Button variant="electric" disabled={busy} onClick={() => void repost()}>
              <RefreshCw /> {L("إعادة نشر كطلب جديد", "Repost as a new request")}
            </Button>
          )}
        </div>
      )}

      {req.status === "OPEN" && (
        <div className="flex flex-wrap gap-3 border-t pt-4">
          <Button variant="outline" onClick={() => void close("close")}>
            {L("وجدت ما أحتاجه — أغلق الطلب", "Found it — close the request")}
          </Button>
          <Button variant="ghost" onClick={() => void close("cancel")}>
            {L("إلغاء الطلب", "Cancel request")}
          </Button>
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{L("تعديل تفاصيل الطلب", "Edit request details")}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <Input value={editing.title} maxLength={200} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              <Textarea
                rows={4}
                maxLength={4000}
                placeholder={L("تفاصيل إضافية", "More details")}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
              <ContactHint text={editing.description} side="customer" />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  placeholder={L("الماركة", "Brand")}
                  value={editing.brand}
                  maxLength={100}
                  onChange={(e) => setEditing({ ...editing, brand: e.target.value })}
                />
                <Input
                  type="number"
                  min={1}
                  max={10000}
                  value={editing.quantity}
                  onChange={(e) => setEditing({ ...editing, quantity: Math.min(10000, Math.max(1, Number(e.target.value) || 1)) })}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {L("يمكن التعديل حتى وصول أول عرض. لتغيير القسم أو الدولة أعد نشر الطلب.", "Editable until the first offer. To change category or country, repost.")}
              </p>
              <Button variant="electric" className="w-full" disabled={busy || editing.title.trim().length < 2} onClick={() => void saveEdit()}>
                {busy && <Loader2 className="animate-spin" />}
                {L("حفظ", "Save")}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!contact} onOpenChange={(o) => !o && setContact(null)}>
        <DialogContent>
          {contact && (
            <>
              <DialogHeader>
                <DialogTitle>{contact.data.trader.companyName}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                {contact.data.whatsappUrl && (
                  <Button asChild variant="electric" size="lg" className="w-full">
                    <a
                      href={`${contact.data.whatsappUrl}?text=${encodeURIComponent(
                        L(`السلام عليكم، بخصوص عرضكم على مونترا لطلب: ${req.title} (${req.reference})`, `Hello, about your Montra offer for: ${req.title} (${req.reference})`),
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle />
                      {L("راسله على واتساب", "Message on WhatsApp")}
                    </a>
                  </Button>
                )}
                {contact.data.phone && (
                  <Button asChild variant="outline" size="lg" className="w-full">
                    <a href={`tel:${contact.data.phone}`}>
                      <Phone />
                      <span dir="ltr">{contact.data.phone}</span>
                    </a>
                  </Button>
                )}
                {contact.data.trader.address && <p className="text-sm text-muted-foreground">{contact.data.trader.address}</p>}
                {!contact.offer.myReview && rateLater(contact.offer) && (
                  <p className="border-t pt-3 text-xs text-muted-foreground">
                    {contact.offer.rateableAt
                      ? L(
                          `يمكنك تقييم التاجر بعد التعامل معه، ابتداءً من ${new Date(contact.offer.rateableAt).toLocaleString("ar-EG")}.`,
                          `You can rate the trader after dealing with them, from ${new Date(contact.offer.rateableAt).toLocaleString("en-US")}.`,
                        )
                      : L("يمكنك تقييم التاجر لاحقًا، بعد التعامل معه. سنذكّرك بذلك.", "You can rate the trader later, after dealing with them. We will remind you.")}
                  </p>
                )}
                {!contact.offer.myReview && !rateLater(contact.offer) && (
                  <div className="border-t pt-3">
                    <RateTrader
                      offerId={contact.offer.id}
                      traderName={contact.data.trader.companyName}
                      onDone={(rating) => {
                        setReq((r) =>
                          r ? { ...r, offers: r.offers.map((x) => (x.id === contact.offer.id ? { ...x, myReview: { rating, comment: null } } : x)) } : r,
                        );
                        setContact(null);
                      }}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
