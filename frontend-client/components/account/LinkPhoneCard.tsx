"use client";

/**
 * «اربط رقم هاتفك لتسجيل الدخول من التطبيق»: the customer app signs in by phone
 * (WhatsApp code) only, so an email-only web account cannot open it until it
 * proves a mobile number: POST /auth/otp/request, then POST /auth/otp/link
 * (backend PhoneAuthService.link; 409 when another account already uses the number).
 * Hidden once the account has a sign-in phone. Anchor: /profile#link-phone
 * (the prompt after an email sign-in points here).
 */
import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Loader2, Smartphone } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import type { Country } from "@/lib/market/types";
import { apiError } from "@/components/market/shared";

export function LinkPhoneCard() {
  const { locale } = useI18n();
  const isAr = locale === "ar";
  const user = useAuthStore((s) => s.user);
  const fetchUser = useAuthStore((s) => s.fetchUser);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState("EG");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  const hidden = !user || !!user.loginPhone;

  useEffect(() => {
    if (hidden) return;
    apiClient
      .getCountries(true)
      .then(setCountries)
      .catch(() => undefined);
  }, [hidden]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  if (hidden) return null;

  const digits = phone.replace(/[^\d٠-٩]/g, "");

  const send = async () => {
    setError(null);
    if (digits.length < 7) {
      setError(isAr ? "الرقم ناقص. اكتب رقم الهاتف كاملًا." : "The number is too short. Type the full number.");
      return;
    }
    setBusy(true);
    try {
      const r = await apiClient.requestPhoneOtp(phone, countryCode);
      setStep("code");
      setCode("");
      setResendIn(r.resendInSeconds);
    } catch (err) {
      setError(apiError(err, isAr ? "تعذّر إرسال الكود. جرّب مرة أخرى." : "Could not send the code. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const link = async () => {
    if (code.length !== 6 || busy) return;
    setError(null);
    setBusy(true);
    try {
      await apiClient.linkPhone({ phone, countryCode, code });
      await fetchUser();
      toast.success(isAr ? "تم ربط رقمك. سجّل الدخول به في التطبيق." : "Number linked. Use it to sign in to the app.");
    } catch (err) {
      setError(apiError(err, isAr ? "الكود غير صحيح أو انتهت صلاحيته." : "The code is wrong or expired."));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card id="link-phone" className="scroll-mt-24">
      <CardHeader className="border-b border-border">
        <CardTitle className="flex items-center gap-2">
          <Smartphone className="size-4 text-muted-foreground" />
          {isAr ? "اربط رقم هاتفك لتسجيل الدخول من التطبيق" : "Link your phone to sign in to the app"}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {isAr
            ? "يسجّل تطبيق مونترا الدخول برقم الهاتف وكود واتساب. اربط رقمك مرة واحدة لتجد طلباتك نفسها في التطبيق."
            : "The Montra app signs in with a phone number and a WhatsApp code. Link your number once to see the same orders in the app."}
        </p>
      </CardHeader>
      <CardContent className="pt-6">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (busy) return;
            void (step === "phone" ? send() : link());
          }}
        >
          {step === "phone" ? (
            <div className="space-y-2">
              <Label htmlFor="link-phone-number">{isAr ? "رقم الهاتف" : "Phone number"}</Label>
              <div className="flex gap-2" dir="ltr">
                <select
                  aria-label={isAr ? "الدولة" : "Country"}
                  className="h-12 shrink-0 rounded border-[1.5px] border-input bg-card px-3 text-sm font-semibold text-foreground focus-visible:border-action focus-visible:outline-none"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                >
                  {countries.length === 0 && <option value="EG">EG +20</option>}
                  {countries.map((x) => (
                    <option key={x.code} value={x.code}>
                      {x.code} +{x.dialCode}
                    </option>
                  ))}
                </select>
                <Input
                  id="link-phone-number"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  aria-invalid={!!error}
                  className="tabular-nums"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="link-phone-code">
                {isAr ? "الكود الذي وصلك على واتساب" : "The code you received on WhatsApp"}
              </Label>
              <Input
                id="link-phone-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                aria-invalid={!!error}
                className="text-center font-semibold tabular-nums tracking-widest"
              />
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <button type="button" className="min-h-11 font-semibold text-action hover:underline" onClick={() => setStep("phone")}>
                  {isAr ? "تعديل الرقم" : "Change the number"}
                </button>
                <button
                  type="button"
                  disabled={resendIn > 0 || busy}
                  className="min-h-11 text-muted-foreground hover:underline disabled:no-underline disabled:opacity-60"
                  onClick={() => void send()}
                >
                  {resendIn > 0
                    ? isAr ? `إعادة الإرسال بعد ${resendIn} ث` : `Resend in ${resendIn}s`
                    : isAr ? "أعد إرسال الكود" : "Resend the code"}
                </button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" variant="electric" disabled={busy || (step === "code" && code.length !== 6)}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {step === "phone"
              ? isAr ? "أرسل الكود على واتساب" : "Send the code on WhatsApp"
              : isAr ? "اربط الرقم" : "Link the number"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
