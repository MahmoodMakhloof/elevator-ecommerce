"use client";

import { useEffect, useState } from "react";

import { AuthAlert, FieldError } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { toLatinDigits } from "@/lib/latin-digits";
import { useAuthStore } from "@/lib/store/auth.store";

interface Country {
  code: string;
  nameAr: string;
  nameEn: string;
  dialCode: string;
}

const PHONE_MIN_DIGITS = 6;
const CODE_LENGTH = 6;

/**
 * Phone + WhatsApp code sign-in — the business app's sign-in on the portal
 * (POST /auth/otp/request, then /auth/otp/verify with audience=business, so an unknown
 * number is refused instead of becoming a customer). The session is the httpOnly
 * cookie the API sets for web clients. `onSignedIn` runs the same checks as the
 * e-mail form (portal role, welcome toast, redirect).
 */
export function PhoneLoginForm({ onSignedIn }: { onSignedIn: () => Promise<void> | void }) {
  const { t, locale } = useI18n();
  const l = t.auth.login;
  const loginWithPhone = useAuthStore((s) => s.loginWithPhone);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState("EG");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [channel, setChannel] = useState<"whatsapp" | "sms">("whatsapp");
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .getGeoCountries(false)
      .then((rows) => setCountries(rows.filter((c) => c.isEnabled !== false)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const digits = toLatinDigits(phone).replace(/[^\d+]/g, "");

  const send = async (via?: "sms") => {
    setError(null);
    setFieldError(null);
    if (digits.replace(/\D/g, "").length < PHONE_MIN_DIGITS) {
      setFieldError(l.phoneInvalid);
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.requestPhoneOtp(digits, countryCode, via);
      setChannel(res.channel ?? via ?? "whatsapp");
      setSmsAvailable(Boolean(res.smsAvailable));
      setCooldown(Math.max(0, Math.round(res.resendInSeconds ?? 60)));
      setCode("");
      setStep("code");
    } catch (err) {
      setError(getErrorStatus(err) === 429 ? l.tooManyCodes : getErrorMessage(err, t, l.loginError));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError(null);
    setFieldError(null);
    const clean = toLatinDigits(code).replace(/\D/g, "");
    if (clean.length !== CODE_LENGTH) {
      setFieldError(l.codeInvalid);
      return;
    }
    setBusy(true);
    try {
      await loginWithPhone({ phone: digits, countryCode, code: clean, locale });
      await onSignedIn();
    } catch (err) {
      const status = getErrorStatus(err);
      const data = (err as { response?: { data?: { code?: unknown; accountKind?: unknown } } })?.response?.data;
      const code = data?.code;
      setError(
        status === 401
          ? l.wrongCode
          : status === 404
            ? l.phoneNoAccount
            : status === 403 && code === "NO_BUSINESS_ACCESS"
              ? data?.accountKind === "PROVIDER"
                ? l.phoneProviderAccount
                : l.phoneNoBusinessAccess
              : getErrorMessage(err, t, l.loginError),
      );
    } finally {
      setBusy(false);
    }
  };

  if (step === "code") {
    return (
      <form
        className="flex flex-col gap-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void verify();
        }}
      >
        {error ? <AuthAlert>{error}</AuthAlert> : null}
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {interpolate(channel === "sms" ? l.codeSentSms : l.codeSentWhatsapp, { phone: "" })}
          <bdi dir="ltr" className="font-medium text-foreground">
            {digits}
          </bdi>
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor="otp-code">{l.code}</Label>
          <Input
            id="otp-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            dir="ltr"
            autoFocus
            maxLength={CODE_LENGTH}
            className="text-center text-lg tracking-[0.4em] tabular"
            value={code}
            onChange={(e) => setCode(toLatinDigits(e.target.value).replace(/\D/g, "").slice(0, CODE_LENGTH))}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? "otp-code-error" : undefined}
          />
          <FieldError id="otp-code-error">{fieldError ?? undefined}</FieldError>
        </div>
        <Button type="submit" variant="electric" size="lg" className="w-full" disabled={busy}>
          {busy ? (
            <>
              <ButtonLoading />
              {l.loggingIn}
            </>
          ) : (
            l.loginBtn
          )}
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => setStep("phone")}>
            {l.changeNumber}
          </Button>
          {cooldown > 0 ? (
            <span className="text-xs text-muted-foreground tabular">{interpolate(l.resendIn, { seconds: cooldown })}</span>
          ) : (
            <span className="flex flex-wrap gap-3">
              <Button type="button" variant="link" size="sm" className="h-auto px-0" disabled={busy} onClick={() => void send()}>
                {l.resend}
              </Button>
              {smsAvailable && channel !== "sms" ? (
                <Button type="button" variant="link" size="sm" className="h-auto px-0" disabled={busy} onClick={() => void send("sms")}>
                  {l.sendSms}
                </Button>
              ) : null}
            </span>
          )}
        </div>
      </form>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void send();
      }}
    >
      {error ? <AuthAlert>{error}</AuthAlert> : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="login-phone">{l.phone}</Label>
        <div className="flex gap-2" dir="ltr">
          <label htmlFor="login-country" className="sr-only">
            {l.country}
          </label>
          <select
            id="login-country"
            className="h-10 shrink-0 rounded-md border border-input bg-background px-2 text-sm"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
          >
            {countries.length === 0 ? <option value="EG">EG +20</option> : null}
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {`${locale === "ar" ? c.nameAr : c.nameEn} +${c.dialCode}`}
              </option>
            ))}
          </select>
          <Input
            id="login-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            autoFocus
            className="min-w-0 flex-1 text-start"
            placeholder={l.phonePlaceholder}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? "login-phone-error" : "login-phone-hint"}
          />
        </div>
        {fieldError ? (
          <FieldError id="login-phone-error">{fieldError}</FieldError>
        ) : (
          <p id="login-phone-hint" className="text-xs leading-relaxed text-muted-foreground">
            {l.phoneHint}
          </p>
        )}
      </div>
      <Button type="submit" variant="electric" size="lg" className="w-full" disabled={busy}>
        {busy ? (
          <>
            <ButtonLoading />
            {l.sendingCode}
          </>
        ) : (
          l.sendCode
        )}
      </Button>
    </form>
  );
}
