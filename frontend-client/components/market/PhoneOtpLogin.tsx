"use client";

import { useEffect, useState } from "react";
import { Loader2, MessageCircle, MessageSquareText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { Country } from "@/lib/market/types";
import { apiError, flag, useMarket } from "./shared";

/**
 * Sign in (or sign up) with a mobile number and a code sent on WhatsApp. No
 * password, no email: works for a number from any Arab country, and for an
 * expatriate's foreign number typed with "+".
 */
export function PhoneOtpLogin({ onSuccess }: { onSuccess: () => void }) {
  const { L, name, locale } = useMarket();
  const fetchUser = useAuthStore((s) => s.fetchUser);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState("EG");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  // SMS fallback: offered after the cooldown when the API says it is configured.
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [sentBy, setSentBy] = useState<"whatsapp" | "sms">("whatsapp");

  useEffect(() => {
    Promise.all([apiClient.getCountries(true), apiClient.detectCountry().catch(() => null)]).then(([list, geo]) => {
      setCountries(list);
      if (geo?.detected && list.some((c) => c.code === geo.detected)) setCountryCode(geo.detected);
    });
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const dial = countries.find((c) => c.code === countryCode)?.dialCode;

  const send = async (channel?: "sms") => {
    setError(null);
    setBusy(true);
    try {
      const r = await apiClient.requestPhoneOtp(phone, countryCode, channel);
      setStep("code");
      setResendIn(r.resendInSeconds);
      setSmsAvailable(!!r.smsAvailable);
      const via = r.channel ?? "whatsapp";
      setSentBy(via);
      toast.success(via === "sms" ? L("أرسلنا الكود في رسالة SMS", "We sent the code by SMS") : L("أرسلنا الكود على واتساب", "We sent the code on WhatsApp"));
    } catch (err) {
      setError(apiError(err, L("تعذّر إرسال الكود. تأكد من الرقم.", "Could not send the code. Check the number.")));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError(null);
    setBusy(true);
    try {
      await apiClient.verifyPhoneOtp({ phone, countryCode, code, name: fullName || undefined, locale });
      await fetchUser();
      onSuccess();
    } catch (err) {
      setError(apiError(err, L("الكود غير صحيح أو انتهت صلاحيته", "The code is wrong or expired")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {step === "phone" ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void send();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="otp-phone">{L("رقم الموبايل (واتساب)", "Mobile number (WhatsApp)")}</Label>
            <div className="flex gap-2" dir="ltr">
              <select
                aria-label={L("الدولة", "Country")}
                className="h-11 w-32 shrink-0 rounded-md border border-input bg-background px-2 text-sm"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
              >
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {flag(c.code)} +{c.dialCode}
                  </option>
                ))}
              </select>
              <Input
                id="otp-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                autoFocus
                required
                placeholder={countryCode === "EG" ? "010 1234 5678" : L("رقم الموبايل", "Mobile number")}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-11"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {L(
                `سيصلك كود من 6 أرقام على واتساب${dial ? ` (+${dial})` : ""}. لا تحتاج كلمة مرور.`,
                `You will get a 6-digit code on WhatsApp${dial ? ` (+${dial})` : ""}. No password needed.`,
              )}
              {countries.length > 0 && (
                <span className="block">{L(`الدولة: ${name(countries.find((c) => c.code === countryCode))}`, `Country: ${name(countries.find((c) => c.code === countryCode))}`)}</span>
              )}
            </p>
          </div>
          <Button type="submit" variant="electric" size="lg" className="w-full" disabled={busy || phone.trim().length < 6}>
            {busy ? <Loader2 className="animate-spin" /> : <MessageCircle />}
            {L("أرسل الكود على واتساب", "Send code on WhatsApp")}
          </Button>
        </form>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void verify();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="otp-code">{L("الكود", "Code")}</Label>
            <Input
              id="otp-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              dir="ltr"
              className="h-12 text-center text-2xl tracking-[0.5em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d٠-٩]/g, "").slice(0, 6))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="otp-name">{L("اسمك (في أول مرة)", "Your name (first time only)")}</Label>
            <Input id="otp-name" maxLength={100} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <Button type="submit" variant="electric" size="lg" className="w-full" disabled={busy || code.length !== 6}>
            {busy && <Loader2 className="animate-spin" />}
            {L("دخول", "Sign in")}
          </Button>
          <div className="flex items-center justify-between text-xs">
            <button type="button" className="text-muted-foreground underline" onClick={() => setStep("phone")}>
              {L("تغيير الرقم", "Change number")}
            </button>
            <button
              type="button"
              className="font-medium text-primary disabled:text-muted-foreground"
              disabled={resendIn > 0 || busy}
              onClick={() => void send()}
            >
              {resendIn > 0 ? L(`إعادة الإرسال بعد ${resendIn} ث`, `Resend in ${resendIn}s`) : L("إعادة إرسال الكود", "Resend code")}
            </button>
          </div>
          {smsAvailable && sentBy !== "sms" && resendIn <= 0 && (
            <button
              type="button"
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-border py-2 text-sm font-medium text-primary disabled:text-muted-foreground"
              disabled={busy}
              onClick={() => void send("sms")}
            >
              <MessageSquareText className="size-4" />
              {L("لم يصلك الكود؟ أرسل برسالة SMS", "Didn't get the code? Send it by SMS")}
            </button>
          )}
        </form>
      )}
    </div>
  );
}
