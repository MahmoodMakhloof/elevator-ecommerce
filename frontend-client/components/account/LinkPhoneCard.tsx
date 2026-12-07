"use client";

/**
 * «اربط رقم هاتفك لتسجيل الدخول من التطبيق»: the customer app signs in by phone
 * (WhatsApp code) only, so an email-only web account cannot open it until it
 * proves a mobile number: POST /auth/otp/request, then POST /auth/otp/link
 * (backend PhoneAuthService.link; 409 when another account already uses the number).
 * A profile row that opens the flow in a sheet; hidden once the account has a
 * sign-in phone. Anchor: /profile#link-phone (the prompt after an email
 * sign-in points here) opens the sheet straight away.
 */
import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Loader2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet } from "@/components/v2/Sheet";
import { AccountRow } from "@/components/account/AccountRow";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useAccountCopy } from "@/lib/i18n/account";
import type { Country } from "@/lib/market/types";
import { apiError } from "@/components/market/shared";

export function LinkPhoneRow() {
  const c = useAccountCopy();
  const user = useAuthStore((s) => s.user);
  const fetchUser = useAuthStore((s) => s.fetchUser);
  const [open, setOpen] = useState(false);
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
    if (window.location.hash === "#link-phone") setOpen(true);
  }, [hidden]);

  useEffect(() => {
    if (hidden || !open || countries.length) return;
    apiClient
      .getCountries(true)
      .then(setCountries)
      .catch(() => undefined);
  }, [hidden, open, countries.length]);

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
      setError(c.phoneShort);
      return;
    }
    setBusy(true);
    try {
      const r = await apiClient.requestPhoneOtp(phone, countryCode);
      setStep("code");
      setCode("");
      setResendIn(r.resendInSeconds);
    } catch (err) {
      setError(apiError(err, c.sendFailed));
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
      setOpen(false);
      toast.success(c.linked);
    } catch (err) {
      setError(apiError(err, c.codeWrong));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AccountRow
        id="link-phone"
        icon={Smartphone}
        tone="action"
        title={c.linkPhone}
        subtitle={c.linkPhoneSub}
        onClick={() => setOpen(true)}
        data-testid="profile-link-phone-row"
      />
      <Sheet open={open} onOpenChange={setOpen} title={c.linkPhone} description={c.linkPhoneIntro} closeLabel={c.close}>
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
              <Label htmlFor="link-phone-number">{c.phoneLabel}</Label>
              <div className="flex gap-2" dir="ltr">
                <select
                  aria-label={c.country}
                  className="h-12 shrink-0 rounded border-[1.5px] border-input bg-card px-3 text-sm font-medium tabular-nums text-foreground focus-visible:border-action focus-visible:outline-none"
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
                  className="h-12 tabular-nums"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="link-phone-code">{c.codeLabel}</Label>
              <Input
                id="link-phone-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                aria-invalid={!!error}
                className="h-12 text-center text-lg font-bold tabular-nums tracking-widest"
              />
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <button type="button" className="focus-ring min-h-11 rounded font-medium text-action-text hover:underline" onClick={() => setStep("phone")}>
                  {c.changeNumber}
                </button>
                <button
                  type="button"
                  disabled={resendIn > 0 || busy}
                  className="focus-ring min-h-11 rounded text-text-muted hover:underline disabled:no-underline disabled:opacity-60"
                  onClick={() => void send()}
                >
                  {resendIn > 0 ? c.resendIn(resendIn) : c.resend}
                </button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" variant="electric" size="lg" className="w-full" disabled={busy || (step === "code" && code.length !== 6)}>
            {busy && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
            {step === "phone" ? c.sendCode : c.linkNumber}
          </Button>
        </form>
      </Sheet>
    </>
  );
}
