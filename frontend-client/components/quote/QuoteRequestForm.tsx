"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Loader2, LocateFixed, MapPin, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCartStore, type CartItem } from "@/lib/store/cart.store";
import { serverMessage } from "@/lib/join/application";
import { useJoinFormat } from "@/components/join/shared";
import { cn } from "@/lib/utils";
import {
  EMPTY_QUOTE_FORM,
  PAYMENT_PREFERENCE_LABEL,
  offeredPaymentPreferences,
  mapsLink,
  quoteLink,
  quoteRequestSchema,
  saveQuote,
  toQuoteRequestPayload,
  type QuoteRequestForm as QuoteFormValues,
} from "@/lib/quotes/quote-request";

type SubmitError = { title: string; body: string; tone: "warning" | "destructive" };

/**
 * The cart's "send as a quote request" form: name, mobile and where to
 * deliver. No account needed — the Montra team calls back with prices.
 */
export function QuoteRequestForm({ lines }: { lines: CartItem[] }) {
  const { L } = useJoinFormat();
  const router = useRouter();
  const { user } = useAuthStore();
  const clearCart = useCartStore((s) => s.clearCart);
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const [locating, setLocating] = useState(false);
  // Hidden until the settings say deposits are on; the server refuses it otherwise.
  const [depositEnabled, setDepositEnabled] = useState(false);
  useEffect(() => {
    let cancelled = false;
    apiClient
      .getPaymentOptions()
      .then((o) => !cancelled && setDepositEnabled(!!o.depositEnabled))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const [locationError, setLocationError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<QuoteFormValues>({
    resolver: zodResolver(quoteRequestSchema),
    defaultValues: {
      ...EMPTY_QUOTE_FORM,
      contactName: user?.name ?? "",
      phone: user?.phone ?? "",
      email: user?.email ?? "",
    },
  });
  const payment = useWatch({ control, name: "paymentPreference" });
  const locationUrl = useWatch({ control, name: "locationUrl" });

  const errorText = (code: string | undefined) => {
    switch (code) {
      case "required":
        return L("الخانة دي مطلوبة.", "This field is required.");
      case "tooLong":
        return L("النص طويل زيادة.", "This is too long.");
      case "phone":
        return L("اكتب رقم موبايل مصري صحيح، زي 01012345678.", "Enter a valid Egyptian mobile, e.g. 01012345678.");
      case "email":
        return L("الإيميل مش مظبوط.", "That email doesn't look right.");
      case "address":
        return L("اكتب العنوان بالتفصيل (الشارع والمبنى).", "Enter the full address (street and building).");
      case "url":
        return L("الرابط لازم يبدأ بـ https://", "The link must start with https://");
      default:
        return code ? L("راجع الخانة دي.", "Please check this field.") : undefined;
    }
  };

  const shareLocation = () => {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError(L("المتصفح ده مش بيدعم تحديد الموقع.", "This browser can't share a location."));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setValue("locationUrl", mapsLink(pos.coords.latitude, pos.coords.longitude), { shouldValidate: true });
        setLocating(false);
      },
      () => {
        setLocationError(L("مقدرناش نحدد موقعك — اسمح بالوصول للموقع أو الصق رابط الخريطة.", "Couldn't get your location — allow access or paste a maps link."));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15_000 }
    );
  };

  const onSubmit = async (values: QuoteFormValues) => {
    setSubmitError(null);
    try {
      const res = await apiClient.submitQuoteRequest(toQuoteRequestPayload(lines, values));
      saveQuote(typeof window === "undefined" ? undefined : window.localStorage, {
        reference: res.reference,
        token: res.token,
        createdAt: new Date().toISOString(),
      });
      clearCart();
      router.push(`${quoteLink(res.token)}&new=1`);
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 429) {
        setSubmitError({
          tone: "warning",
          title: L("استنى شوية وجرّب تاني", "Please try again a bit later"),
          body: L("وصلنا طلبات كتير من نفس الجهاز. جرّب بعد شوية أو كلّمنا على واتساب.", "Many requests came from this device. Try again later or reach us on WhatsApp."),
        });
      } else if (status === 400) {
        setSubmitError({
          tone: "destructive",
          title: L("في حاجة محتاجة تتراجع", "Something needs another look"),
          body:
            serverMessage(axios.isAxiosError(err) ? err.response?.data : null) ??
            L("راجع البيانات وجرّب تاني.", "Please check your details and try again."),
        });
      } else {
        setSubmitError({
          tone: "destructive",
          title: L("الطلب موصلش", "Your request didn't go through"),
          body: L("حصلت مشكلة في الاتصال. اتأكد من النت وجرّب تاني.", "There was a connection problem. Check your internet and try again."),
        });
      }
    }
  };

  const field = (name: keyof QuoteFormValues) => ({
    id: `quote-${name}`,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `quote-${name}-error` : undefined,
    ...register(name),
  });
  const fieldError = (name: keyof QuoteFormValues) =>
    errors[name] ? (
      <p id={`quote-${name}-error`} className="text-xs font-medium text-destructive">
        {errorText(errors[name]?.message)}
      </p>
    ) : null;
  const optional = <span className="text-xs font-normal text-muted-foreground">({L("اختياري", "optional")})</span>;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4" aria-label={L("طلب عرض سعر", "Quote request")}>
      <div className="space-y-2">
        <Label htmlFor="quote-contactName">{L("الاسم", "Name")}</Label>
        <Input autoComplete="name" {...field("contactName")} />
        {fieldError("contactName")}
      </div>
      <div className="space-y-2">
        <Label htmlFor="quote-phone">{L("رقم الموبايل", "Mobile number")}</Label>
        <Input type="tel" inputMode="tel" dir="ltr" autoComplete="tel" placeholder="01012345678" className="text-start" {...field("phone")} />
        {fieldError("phone")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="quote-governorate">{L("المحافظة", "Governorate")}</Label>
          <Input autoComplete="address-level1" placeholder={L("مثلاً: القاهرة", "e.g. Cairo")} {...field("governorate")} />
          {fieldError("governorate")}
        </div>
        <div className="space-y-2">
          <Label htmlFor="quote-city">
            {L("المدينة / المنطقة", "City / area")} {optional}
          </Label>
          <Input autoComplete="address-level2" {...field("city")} />
          {fieldError("city")}
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="quote-address">{L("العنوان بالتفصيل", "Full address")}</Label>
        <Textarea rows={2} autoComplete="street-address" placeholder={L("الشارع، رقم المبنى، الدور", "Street, building, floor")} {...field("address")} />
        {fieldError("address")}
      </div>
      <div className="space-y-2">
        <Label htmlFor="quote-locationUrl">
          {L("الموقع على الخريطة", "Location on the map")} {optional}
        </Label>
        <div className="flex gap-2">
          <Input dir="ltr" inputMode="url" placeholder="https://maps.google.com/…" className="min-w-0 flex-1 text-start" {...field("locationUrl")} />
          <Button type="button" variant="outline" onClick={shareLocation} disabled={locating} className="shrink-0">
            {locating ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
            {L("موقعي", "My location")}
          </Button>
        </div>
        {locationUrl && !errors.locationUrl ? (
          <a href={locationUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            <MapPin className="size-3.5" /> {L("افتح على الخريطة", "Open in maps")}
          </a>
        ) : null}
        {locationError ? <p className="text-xs text-warning">{locationError}</p> : null}
        {fieldError("locationUrl")}
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">{L("هتدفع إزاي؟", "How would you like to pay?")}</legend>
        <div role="radiogroup" aria-label={L("طريقة الدفع", "Payment method")} className="grid gap-2">
          {offeredPaymentPreferences(depositEnabled).map((value) => {
            const label = PAYMENT_PREFERENCE_LABEL[value];
            const checked = payment === value;
            return (
              <label
                key={value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  checked ? "border-primary bg-accent/40" : "border-border hover:border-border-strong"
                )}
              >
                <input type="radio" value={value} {...register("paymentPreference")} className="mt-1 accent-[hsl(var(--primary))]" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{L(label.ar, label.en)}</span>
                  <span className="block text-xs text-muted-foreground">{L(label.hint.ar, label.hint.en)}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="quote-notes">
          {L("ملاحظات", "Notes")} {optional}
        </Label>
        <Textarea rows={2} placeholder={L("موديل الأسانسير، عدد الأدوار، أي تفاصيل تساعدنا", "Elevator model, floors, anything that helps")} {...field("notes")} />
        {fieldError("notes")}
      </div>
      <div className="space-y-2">
        <Label htmlFor="quote-email">
          {L("الإيميل", "Email")} {optional}
        </Label>
        <Input type="email" dir="ltr" autoComplete="email" className="text-start" {...field("email")} />
        {fieldError("email")}
      </div>

      {/* Honeypot: hidden from people and assistive tech; bots fill it. (sr-only, not an
          off-screen offset: in RTL a far-left box widens the page on phones.) */}
      <div aria-hidden="true" className="sr-only">
        <label htmlFor="quote-website">Website</label>
        <input id="quote-website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      {submitError ? (
        <Alert variant={submitError.tone === "warning" ? "default" : "destructive"}>
          <AlertTriangle className="size-4" />
          <AlertTitle>{submitError.title}</AlertTitle>
          <AlertDescription>{submitError.body}</AlertDescription>
        </Alert>
      ) : null}

      <Button type="submit" size="xl" variant="electric" className="w-full" disabled={isSubmitting || lines.length === 0}>
        {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4 rtl:-scale-x-100" />}
        {L("إرسال طلب عرض السعر", "Send quote request")}
      </Button>
    </form>
  );
}
