"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import axios from "axios";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Loader2,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { useJoinFormat } from "@/components/join/shared";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { isEgyptianMobile, normalizeEgyptianPhone } from "@/lib/join/digits";
import { serverMessage } from "@/lib/join/application";
import { whatsappHref } from "@/lib/site-config";
import { cn, formatDate } from "@/lib/utils";
import {
  PAYMENT_PREFERENCE_LABEL,
  QUOTE_STATUS_LABEL,
  tokenFromHash,
  type QuoteAccess,
  type QuoteStatus,
  type QuoteView,
} from "@/lib/quotes/quote-request";

const STEPS: QuoteStatus[] = ["NEW", "QUOTED", "ACCEPTED", "PREPARING", "SHIPPED", "DELIVERED"];

const STATUS_TONE: Record<QuoteStatus, string> = {
  NEW: "bg-warning-soft text-warning",
  QUOTED: "bg-accent text-primary",
  ACCEPTED: "bg-success-soft text-success",
  PREPARING: "bg-success-soft text-success",
  SHIPPED: "bg-success-soft text-success",
  DELIVERED: "bg-success-soft text-success",
  DECLINED: "bg-muted text-muted-foreground",
  CANCELLED: "bg-muted text-muted-foreground",
};

/**
 * A customer's quote request: opened from the private link (token in the
 * fragment), with the reference + mobile, or by id when signed in.
 */
export function QuoteTrackClient() {
  const { L, money, num, locale } = useJoinFormat();
  const params = useSearchParams();
  const { user } = useAuthStore();
  const { contact } = useSiteConfig();

  const [access, setAccess] = useState<QuoteAccess | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [ready, setReady] = useState(false);
  const [quote, setQuote] = useState<QuoteView | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState(params.get("ref") ?? "");
  const [phone, setPhone] = useState("");
  const [copied, setCopied] = useState(false);

  // The token lives in the fragment (never sent to a server), so read it on the client.
  useEffect(() => {
    const token = tokenFromHash(window.location.hash);
    setIsNew(/(?:^#|&)new=1(?:&|$)/.test(window.location.hash));
    const id = params.get("id");
    if (token) setAccess({ token });
    else if (id && user) setAccess({ id });
    setReady(true);
  }, [params, user]);

  const load = useCallback(
    async (a: QuoteAccess) => {
      setLoading(true);
      setError(null);
      setNotFound(false);
      try {
        setQuote(await apiClient.getQuoteRequest(a));
      } catch (err) {
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        if (status === 404) setNotFound(true);
        else if (status === 429) setError(L("محاولات كتير — استنى دقيقة وجرّب تاني.", "Too many attempts — wait a minute and try again."));
        else setError(L("مقدرناش نجيب الطلب. اتأكد من النت وجرّب تاني.", "Couldn't load the request. Check your connection and try again."));
      } finally {
        setLoading(false);
      }
    },
    [L]
  );

  useEffect(() => {
    if (access) load(access);
  }, [access, load]);

  const lookUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reference.trim() || !isEgyptianMobile(phone)) {
      setError(L("اكتب رقم الطلب ورقم الموبايل اللي بعت بيه.", "Enter the reference and the mobile you sent it with."));
      return;
    }
    setAccess({ reference: reference.trim(), phone: normalizeEgyptianPhone(phone) });
  };

  const act = async (kind: "accept" | "decline") => {
    if (!access) return;
    setBusy(kind);
    setError(null);
    try {
      setQuote(kind === "accept" ? await apiClient.acceptQuote(access) : await apiClient.declineQuote(access, reason.trim() || undefined));
      setDeclining(false);
    } catch (err) {
      setError(
        serverMessage(axios.isAxiosError(err) ? err.response?.data : null) ??
          L("محصلش — حدّث الصفحة وجرّب تاني.", "That didn't work — refresh and try again.")
      );
    } finally {
      setBusy(null);
    }
  };

  const shareLink = useMemo(() => (typeof window === "undefined" ? "" : window.location.href.replace(/&new=1/, "")), [quote]); // eslint-disable-line react-hooks/exhaustive-deps
  const waHref = quote
    ? whatsappHref(
        contact.whatsapp,
        L(`السلام عليكم، بخصوص طلب عرض السعر رقم ${quote.reference}`, `Hello, about my quote request ${quote.reference}`)
      )
    : null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the link is still in the address bar.
    }
  };

  if (!ready || (access && loading && !quote)) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label={L("جاري التحميل", "Loading")} />
      </div>
    );
  }

  if (!quote) {
    return (
      <div className="mx-auto max-w-md">
        <h1 className="text-2xl font-bold">{L("تابع طلب عرض السعر", "Track your quote request")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {L("اكتب رقم الطلب (QR-…) ورقم الموبايل اللي بعت بيه.", "Enter the reference (QR-…) and the mobile you sent it with.")}
        </p>
        <form onSubmit={lookUp} className="mt-6 space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm" aria-label={L("بحث عن طلب", "Find a request")}>
          <div className="space-y-2">
            <Label htmlFor="track-ref">{L("رقم الطلب", "Reference")}</Label>
            <Input id="track-ref" dir="ltr" className="text-start font-mono uppercase" placeholder="QR-ABC123" value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="track-phone">{L("رقم الموبايل", "Mobile number")}</Label>
            <Input id="track-phone" type="tel" inputMode="tel" dir="ltr" className="text-start" placeholder="01012345678" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          {notFound ? (
            <p className="text-sm font-medium text-destructive">{L("مش لاقيين طلب بالبيانات دي.", "No request matches those details.")}</p>
          ) : null}
          {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
            {L("اعرض الطلب", "Show request")}
          </Button>
        </form>
      </div>
    );
  }

  const priced = quote.total != null;
  const stepIndex = STEPS.indexOf(quote.status);
  const closed = quote.status === "DECLINED" || quote.status === "CANCELLED";
  const payment = PAYMENT_PREFERENCE_LABEL[quote.paymentPreference];
  const statusLabel = QUOTE_STATUS_LABEL[quote.status];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {isNew ? (
        <Alert className="border-success/30 bg-success-soft/40">
          <CheckCircle2 className="size-4 text-success" />
          <AlertTitle>{L("طلبك وصل — شكراً!", "Request received — thank you!")}</AlertTitle>
          <AlertDescription>
            {L(
              "فريق مونترا بيسعّر طلبك وهيكلّمك على رقمك. احفظ الصفحة دي — منها تشوف العرض وتوافق عليه.",
              "The Montra team is pricing your request and will call you. Keep this page — it's where you'll see and accept the quote."
            )}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{L("طلب عرض سعر", "Quote request")}</p>
          <h1 className="mt-1 font-mono text-2xl font-bold tracking-wider" dir="ltr">
            {quote.reference}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">{formatDate(quote.createdAt, locale)}</p>
        </div>
        <span className={cn("rounded-full px-3 py-1 text-sm font-semibold", STATUS_TONE[quote.status])} data-testid="quote-status">
          {L(statusLabel.ar, statusLabel.en)}
        </span>
      </div>

      {!closed ? (
        <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label={L("مراحل الطلب", "Progress")}>
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-col gap-1.5">
              <span className={cn("h-1.5 rounded-full", i <= stepIndex ? "bg-primary" : "bg-muted")} />
              <span className={cn("text-[11px] leading-tight", i <= stepIndex ? "font-semibold text-foreground" : "text-muted-foreground")}>
                {L(QUOTE_STATUS_LABEL[s].ar, QUOTE_STATUS_LABEL[s].en)}
              </span>
            </li>
          ))}
        </ol>
      ) : null}

      {quote.status === "NEW" ? (
        <div className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4 text-sm">
          <Clock className="mt-0.5 size-5 shrink-0 text-warning" />
          <p className="leading-relaxed">
            {L(
              "بندوّر على أحسن سعر لكل المنتجات. هنكلّمك على ",
              "We're finding the best price for every product. We'll call you on "
            )}
            <bdi dir="ltr" className="font-semibold">{quote.phone}</bdi>
            {L(" وهيظهر العرض هنا.", " and the quote will show here.")}
          </p>
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <ul className="divide-y divide-border">
          {quote.items.map((line) => {
            const name = locale === "ar" ? line.nameAr || line.name : line.name;
            return (
              <li key={line.id} className="flex items-center gap-4 p-4">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-md border border-border bg-surface">
                  {line.image ? <Image src={line.image} alt={name} fill sizes="64px" className="object-cover" /> : <ProductImagePlaceholder />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name}</p>
                  <p className="text-xs text-muted-foreground">
                    {L("الكمية", "Qty")}: {num(line.quantity)}
                    {line.unitPrice != null && line.quantity > 1 ? ` · ${money(line.unitPrice)} ${L("للوحدة", "each")}` : ""}
                  </p>
                </div>
                <div className="text-end">
                  {line.lineTotal != null ? (
                    <span className="font-bold tabular-nums">{money(line.lineTotal)}</span>
                  ) : (
                    <Badge variant="secondary" className="gap-1">
                      <FileText className="size-3" />
                      {L("قيد التسعير", "Pricing")}
                    </Badge>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {priced ? (
          <CardContent className="space-y-2 border-t border-border bg-surface/50 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{L("المنتجات", "Products")}</span>
              <span className="tabular-nums">{money(quote.subtotal!)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{L("الشحن", "Shipping")}</span>
              <span className="tabular-nums">{quote.shippingFee ? money(quote.shippingFee) : L("مجاني", "Free")}</span>
            </div>
            <div className="flex items-baseline justify-between border-t border-border pt-2">
              <span className="font-semibold">{L("الإجمالي", "Total")}</span>
              <span className="text-2xl font-bold tabular-nums" data-testid="quote-total">
                {money(quote.total!)}
              </span>
            </div>
            {quote.deliveryDays != null ? (
              <p className="text-xs text-muted-foreground">
                {L(`التوصيل خلال ${num(quote.deliveryDays)} يوم من الموافقة`, `Delivery within ${quote.deliveryDays} days of acceptance`)}
              </p>
            ) : null}
            {quote.status === "QUOTED" && quote.validUntil ? (
              <p className={cn("text-xs", quote.expired ? "font-semibold text-destructive" : "text-muted-foreground")}>
                {quote.expired
                  ? L("العرض انتهى — كلّمنا ونحدّث لك الأسعار.", "This quote has expired — contact us for updated prices.")
                  : L(`العرض ساري لحد ${formatDate(quote.validUntil, "ar")}`, `Valid until ${formatDate(quote.validUntil, "en")}`)}
              </p>
            ) : null}
          </CardContent>
        ) : null}
      </Card>

      {quote.customerNote ? (
        <div className="rounded-lg border border-border bg-card p-4 text-sm leading-relaxed">
          <p className="mb-1 text-xs font-semibold text-muted-foreground">{L("ملاحظة من فريق مونترا", "Note from the Montra team")}</p>
          <p className="whitespace-pre-line">{quote.customerNote}</p>
        </div>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {quote.canAccept || quote.canDecline ? (
        <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
          {quote.canAccept ? (
            <>
              <p className="text-sm">
                {L("بالموافقة، فريق مونترا هيكلّمك بتفاصيل الدفع ويبدأ يجهّز طلبك. طريقة الدفع اللي اخترتها: ", "When you accept, the Montra team will call you with payment details and start preparing your order. Your payment choice: ")}
                <span className="font-semibold">{L(payment.ar, payment.en)}</span>
              </p>
              <Button size="xl" variant="electric" className="w-full" onClick={() => act("accept")} disabled={busy !== null}>
                {busy === "accept" ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                {L("موافق على العرض", "Accept quote")}
              </Button>
            </>
          ) : null}
          {quote.canDecline ? (
            declining ? (
              <div className="space-y-2">
                <Label htmlFor="decline-reason">
                  {L("ليه؟", "Why?")} <span className="text-xs font-normal text-muted-foreground">({L("اختياري", "optional")})</span>
                </Label>
                <Textarea id="decline-reason" rows={2} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
                <div className="flex gap-2">
                  <Button variant="destructive" onClick={() => act("decline")} disabled={busy !== null}>
                    {busy === "decline" ? <Loader2 className="size-4 animate-spin" /> : <XCircle className="size-4" />}
                    {quote.status === "NEW" ? L("ألغِ الطلب", "Cancel request") : L("ارفض العرض", "Decline quote")}
                  </Button>
                  <Button variant="ghost" onClick={() => setDeclining(false)}>
                    {L("رجوع", "Back")}
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="ghost" className="w-full text-muted-foreground" onClick={() => setDeclining(true)}>
                {quote.status === "NEW" ? L("إلغاء الطلب", "Cancel request") : L("مش موافق", "Decline")}
              </Button>
            )
          ) : null}
        </div>
      ) : null}

      {quote.status === "ACCEPTED" || quote.status === "PREPARING" || quote.status === "SHIPPED" ? (
        <div className="flex items-start gap-3 rounded-lg border border-success/30 bg-success-soft/40 p-4 text-sm">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" />
          <p className="leading-relaxed">
            {quote.paid
              ? L("الدفع وصلنا. مونترا مسؤولة عن توريد طلبك لحد ما يوصلك.", "Payment received. Montra is responsible for supplying your order until it reaches you.")
              : L("فريق مونترا هيكلّمك بتفاصيل الدفع. مونترا مسؤولة عن توريد طلبك لحد ما يوصلك.", "The Montra team will call you with payment details. Montra is responsible for supplying your order until it reaches you.")}
          </p>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {waHref ? (
          <Button asChild variant="outline" className="border-[#25D366]/40 text-foreground">
            <a href={waHref} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon className="size-4 text-[#25D366]" />
              {L("تابع طلبك على واتساب", "Follow up on WhatsApp")}
            </a>
          </Button>
        ) : null}
        {"token" in (access ?? {}) ? (
          <Button variant="outline" onClick={copyLink}>
            <Copy className="size-4" />
            {copied ? L("اتنسخ!", "Copied!") : L("انسخ لينك الطلب", "Copy request link")}
          </Button>
        ) : null}
      </div>

      <div className="text-sm text-muted-foreground">
        <p>
          {L("العنوان: ", "Address: ")}
          {[quote.address, quote.city, quote.governorate].filter(Boolean).join("، ")}
        </p>
        <p className="mt-1">
          <Link href="/items" className="font-medium text-primary hover:underline">
            {L("كمّل تسوّق", "Continue shopping")}
          </Link>
        </p>
      </div>
    </div>
  );
}
