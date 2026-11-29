"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { BadgeCheck, Clock, Globe2, Loader2, MessageCircle, Phone, ShieldCheck, Truck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Stars } from "@/components/trust/Stars";
import { RateTrader } from "@/components/market/RateTrader";
import { apiError, flag, useMarket } from "@/components/market/shared";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { PartOffer, PartRequestDetail, TraderContact } from "@/lib/market/types";
import { StatusBadge } from "../MyRequestsClient";

const POLL_MS = 30_000;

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

  const load = useCallback(async () => {
    try {
      setReq(await apiClient.getMyPartRequest(id));
    } catch (err) {
      setError(apiError(err, L("تعذّر تحميل الطلب", "Could not load the request")));
    }
  }, [id, L]);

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
      setReq((r) => (r ? { ...r, offers: r.offers.map((o) => (o.id === offer.id ? { ...o, contacted: true } : o)) } : r));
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

  if (error) return <p className="mx-auto max-w-3xl px-4 py-10 text-destructive">{error}</p>;
  if (!req) return <Loader2 className="mx-auto my-16 size-6 animate-spin text-muted-foreground" />;

  const cur = req.country.currency;
  const dec = req.country.currencyDecimals;
  const active = req.offers.filter((o) => o.status === "ACTIVE");
  const best = active[0]?.id;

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
        <StatusBadge status={req.status} />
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
        </div>
      </Card>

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

        {req.offers.length === 0 && req.status === "OPEN" && (
          <Card className="p-6 text-center text-sm text-muted-foreground">
            {L(
              "أرسلنا طلبك للتجار. ستصلك العروض هنا وعلى واتساب — عادةً خلال دقائق.",
              "Your request went out to traders. Offers will appear here and on WhatsApp — usually within minutes.",
            )}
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
                    {o.trader.rating > 0 && <Stars value={o.trader.rating} />}
                    <span>{ago(o.createdAt)}</span>
                  </div>
                </div>
                {o.id === best && <Badge variant="success">{L("أقل سعر", "Best price")}</Badge>}
                {expired && <Badge variant="outline">{L("انتهت صلاحيته", "Expired")}</Badge>}
              </div>

              <ul className="divide-y rounded-md border">
                {o.options.map((opt, i) => (
                  <li key={i} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span>{opt.label || L("السعر", "Price")}</span>
                    <span className="font-bold">{money(opt.price, o.currency, dec)}</span>
                  </li>
                ))}
              </ul>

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
              {o.note && <p className="rounded-md bg-muted/50 p-2 text-sm">{o.note}</p>}

              <div className="flex flex-wrap items-center gap-2">
                <Button variant={o.id === best ? "electric" : "outline"} disabled={revealing === o.id} onClick={() => void reveal(o)}>
                  {revealing === o.id ? <Loader2 className="animate-spin" /> : <Phone />}
                  {o.contacted ? L("بيانات التواصل", "Contact details") : L("تواصل مع التاجر", "Contact the trader")}
                </Button>
                {o.contacted && !o.myReview && (
                  <span className="text-xs text-muted-foreground">{L("اشتريت منه؟ قيّمه من بيانات التواصل.", "Bought from them? Rate them in contact details.")}</span>
                )}
                {o.myReview && <Stars value={o.myReview.rating} />}
              </div>
            </Card>
          );
        })}
      </div>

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
                {!contact.offer.myReview && (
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
