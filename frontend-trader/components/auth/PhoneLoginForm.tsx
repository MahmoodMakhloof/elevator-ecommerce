"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";

import { AuthAlert, AuthHeading, AuthSteps, FieldError } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/button";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { useManagedMarket } from "@/lib/use-managed-market";
import { toLatinDigits } from "@/lib/latin-digits";
import { useAuthStore } from "@/lib/store/auth.store";
import { cn } from "@/lib/utils";

interface Country {
  code: string;
  nameAr: string;
  nameEn: string;
  dialCode: string;
}

const PHONE_MIN_DIGITS = 6;
const CODE_LENGTH = 6;

/**
 * Phone + WhatsApp code sign-in, after the approved A-Phone → A-Otp references
 * (docs/design/montra-v2) — the business app's sign-in on the portal
 * (POST /auth/otp/request, then /auth/otp/verify with audience=business, so an unknown
 * number is refused instead of becoming a customer). The session is the httpOnly
 * cookie the API sets for web clients. `onSignedIn` runs the same checks as the
 * e-mail form (portal role, welcome toast, redirect). `secondary` renders under the
 * number step (the e-mail link, the join link); one primary per step (ق١).
 */
export function PhoneLoginForm({
  onSignedIn,
  error: outerError,
  secondary,
}: {
  onSignedIn: () => Promise<void> | void;
  /** An error raised after sign-in (e.g. not a portal account). */
  error?: string | null;
  secondary?: React.ReactNode;
}) {
  const { t, locale } = useI18n();
  const l = t.auth.login;
  const managed = useManagedMarket();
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
  const dial = countries.find((c) => c.code === countryCode)?.dialCode ?? (countryCode === "EG" ? "20" : "");
  const shownPhone = digits.startsWith("+") ? digits : `+${dial} ${digits.replace(/^0+/, "")}`;
  const shownError = error ?? outerError ?? null;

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

  const verify = async (value?: string) => {
    setError(null);
    setFieldError(null);
    const clean = toLatinDigits(value ?? code).replace(/\D/g, "");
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
      const reason = data?.code;
      setError(
        status === 401
          ? l.wrongCode
          : status === 404
            ? l.phoneNoAccount
            : status === 403 && reason === "NO_BUSINESS_ACCESS"
              ? data?.accountKind === "PROVIDER"
                ? l.phoneProviderAccount
                : l.phoneNoBusinessAccess
              : getErrorMessage(err, t, l.loginError),
      );
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const editNumber = () => {
    setStep("phone");
    setError(null);
    setFieldError(null);
  };

  if (step === "code") {
    const minutes = Math.floor(cooldown / 60);
    const seconds = String(cooldown % 60).padStart(2, "0");
    return (
      <form
        className="flex flex-col gap-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void verify();
        }}
      >
        <AuthSteps step={2} total={2} label={interpolate(l.stepOf, { n: 2, total: 2 })} />
        <AuthHeading
          title={l.otpTitle}
          body={
            <span aria-live="polite">
              {channel === "sms" ? l.sentSms : l.sentWhatsapp}{" "}
              <bdi dir="ltr" className="font-bold tabular-nums text-foreground">
                {shownPhone}
              </bdi>
              {" · "}
              <button type="button" onClick={editNumber} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded font-medium text-action-text hover:underline">
                {l.edit}
              </button>
            </span>
          }
        />
        {shownError ? <AuthAlert>{shownError}</AuthAlert> : null}
        <div className="flex flex-col gap-2">
          <OtpBoxes
            id="otp-code"
            label={l.code}
            value={code}
            invalid={Boolean(fieldError || error)}
            describedBy={fieldError ? "otp-code-error" : undefined}
            onChange={(v) => {
              setCode(v);
              if (fieldError) setFieldError(null);
            }}
            onComplete={(v) => {
              if (!busy) void verify(v);
            }}
          />
          <FieldError id="otp-code-error">{fieldError ?? undefined}</FieldError>
        </div>
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 text-[13px] font-medium">
          {cooldown > 0 ? (
            <span className="text-text-muted" aria-live="polite">
              {l.resendAfter}{" "}
              <b className="tabular-nums text-foreground" dir="ltr">{`${minutes}:${seconds}`}</b>
            </span>
          ) : (
            <button type="button" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-11 rounded text-action-text hover:underline" disabled={busy} onClick={() => void send()}>
              {l.resend}
            </button>
          )}
          {smsAvailable && channel !== "sms" && cooldown <= 0 ? (
            <button type="button" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-11 rounded text-text-muted hover:underline" disabled={busy} onClick={() => void send("sms")}>
              {l.bySms}
            </button>
          ) : null}
        </div>
        <p className="rounded-md bg-signal-soft px-3 py-3 text-xs leading-relaxed text-signal-soft-foreground">{l.autofill}</p>
        <Button type="submit" variant="electric" size="xl" className="h-[54px] w-full" disabled={busy || code.length !== CODE_LENGTH}>
          {busy ? (
            <>
              <ButtonLoading />
              {l.loggingIn}
            </>
          ) : (
            l.confirm
          )}
        </Button>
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
      <AuthSteps step={1} total={2} label={interpolate(l.stepOf, { n: 1, total: 2 })} />
      <AuthHeading title={l.phoneTitle} body={l.phoneBody} />
      {shownError ? <AuthAlert>{shownError}</AuthAlert> : null}
      <div className="flex flex-col gap-2">
        <label htmlFor="login-phone" className="text-[13px] font-medium">
          {l.phoneLabel}
        </label>
        {/* One 56px field: dial code first, digits read left-to-right (A-Phone). */}
        <div
          dir="ltr"
          className={cn(
            "flex h-14 items-stretch overflow-hidden rounded-md border-[1.5px] bg-card transition-[border-color,box-shadow] duration-200",
            "focus-within:border-2 focus-within:border-action focus-within:ring-[3px] focus-within:ring-action/20",
            fieldError ? "border-2 border-destructive" : "border-border-strong",
          )}
        >
          <label htmlFor="login-country" className="sr-only">
            {l.country}
          </label>
          <select
            id="login-country"
            className="shrink-0 cursor-pointer border-0 border-e border-border bg-background px-3 text-sm font-medium tabular-nums text-foreground outline-none"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
          >
            {countries.length === 0 ? <option value="EG">EG +20</option> : null}
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {`${c.code} +${c.dialCode}`}
              </option>
            ))}
          </select>
          <input
            id="login-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            autoFocus
            className="min-w-0 flex-1 bg-transparent px-4 text-lg font-medium tabular-nums tracking-[0.5px] text-foreground outline-none placeholder:text-text-faint"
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
          <p id="login-phone-hint" className="text-xs leading-relaxed text-text-muted">
            {l.phoneHint}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2 text-xs leading-relaxed text-text-muted">
        <MessageCircle className="size-5 shrink-0 text-success" strokeWidth={1.75} aria-hidden="true" />
        {managed ? l.privacyManaged : l.privacy}
      </div>
      <Button type="submit" variant="electric" size="xl" className="h-[54px] w-full" disabled={busy}>
        {busy ? (
          <>
            <ButtonLoading />
            {l.sendingCode}
          </>
        ) : (
          l.sendCode
        )}
      </Button>
      {secondary}
    </form>
  );
}

/**
 * Six boxes (A-Otp) over one real input, so autofill (one-time-code), paste and
 * screen readers all see a single text field. Digits are Latin and LTR.
 */
function OtpBoxes({
  id,
  label,
  value,
  invalid,
  describedBy,
  onChange,
  onComplete,
}: {
  id: string;
  label: string;
  value: string;
  invalid: boolean;
  describedBy?: string;
  onChange: (v: string) => void;
  onComplete: (v: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  return (
    <div className="relative mx-auto flex gap-2" dir="ltr" onClick={() => ref.current?.focus()}>
      {Array.from({ length: CODE_LENGTH }, (_, i) => {
        const active = focused && (i === value.length || (i === CODE_LENGTH - 1 && value.length === CODE_LENGTH));
        return (
          <span
            key={i}
            aria-hidden="true"
            className={cn(
              "flex h-14 w-12 items-center justify-center rounded-md border-[1.5px] bg-card text-2xl font-bold tabular-nums transition-[border-color,box-shadow] duration-200",
              invalid ? "border-destructive" : active ? "border-2 border-action ring-[3px] ring-action/20" : "border-border-strong",
            )}
          >
            {value[i] ?? ""}
          </span>
        );
      })}
      <input
        ref={ref}
        id={id}
        aria-label={label}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={CODE_LENGTH}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const next = toLatinDigits(e.target.value).replace(/\D/g, "").slice(0, CODE_LENGTH);
          onChange(next);
          if (next.length === CODE_LENGTH) onComplete(next);
        }}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className="absolute inset-0 size-full cursor-text bg-transparent text-transparent caret-transparent opacity-0 outline-none"
      />
    </div>
  );
}
