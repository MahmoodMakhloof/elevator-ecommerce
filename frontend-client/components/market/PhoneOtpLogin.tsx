"use client";

/**
 * Sign in (or sign up) with a mobile number and a code sent on WhatsApp — the
 * v2 auth steps A-Phone → A-Otp → A-Profile (docs/design/montra-v2; the last
 * one for an account without a name: a new one, or one the WhatsApp bot or an
 * admin opened). No password, no email: works for a number from any Arab
 * country, and for an expatriate's foreign number typed with "+". SMS is
 * offered after the cooldown when the API says it is configured.
 *
 * `embedded` (inside a sheet, e.g. at «send request»): h2 headings and no
 * sticky footer. The parent can mirror the step in a progress bar.
 */
import { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { apiClient, type DeclaredRole } from "@/lib/api/client";
import { RoleChips } from "@/components/account/RoleChips";
import { rememberRole } from "@/lib/home/role";
import { useAuthStore } from "@/lib/store/auth.store";
import type { Country } from "@/lib/market/types";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";
import { apiError, useMarket } from "./shared";

export type OtpStep = "phone" | "code" | "profile";

const field =
  "h-14 w-full rounded-md border-[1.5px] border-input bg-card transition-[border-color,box-shadow] duration-200 focus-within:border-action focus-within:shadow-focus";

export function PhoneOtpLogin({
  onSuccess,
  onStepChange,
  embedded = false,
  declaredRole,
}: {
  onSuccess: () => void;
  onStepChange?: (step: OtpStep) => void;
  embedded?: boolean;
  /** Sign-up: the «من أنت؟» answer, saved on the account unless it already has one. */
  declaredRole?: DeclaredRole;
}) {
  const { name, locale } = useMarket();
  const c = useV2();
  const fetchUser = useAuthStore((s) => s.fetchUser);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState("EG");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [fullName, setFullName] = useState("");
  // A new account opened on the sign-in page was never asked «من أنت؟» (sign-up asks first). Not inside
  // a sheet: there the person is in the middle of sending something, and the account page asks later.
  const [role, setRole] = useState<DeclaredRole | null>(null);
  const [step, setStepState] = useState<OtpStep>("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [sentBy, setSentBy] = useState<"whatsapp" | "sms">("whatsapp");
  const [codeFocused, setCodeFocused] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
  const H = embedded ? "h2" : "h1";

  const setStep = (s: OtpStep) => {
    setStepState(s);
    setError(null);
    onStepChange?.(s);
  };

  useEffect(() => {
    Promise.all([apiClient.getCountries(true), apiClient.detectCountry().catch(() => null)])
      .then(([list, geo]) => {
        setCountries(list);
        if (geo?.detected && list.some((x) => x.code === geo.detected)) setCountryCode(geo.detected);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const dial = countries.find((x) => x.code === countryCode)?.dialCode;
  const digits = phone.replace(/[^\d٠-٩]/g, "");

  const send = async (channel?: "sms") => {
    setError(null);
    if (digits.length < 7) {
      setError(c.auth.phoneShort);
      return;
    }
    setBusy(true);
    try {
      const r = await apiClient.requestPhoneOtp(phone, countryCode, channel);
      setStep("code");
      setCode("");
      setResendIn(r.resendInSeconds);
      setSmsAvailable(!!r.smsAvailable);
      setSentBy(r.channel ?? "whatsapp");
      requestAnimationFrame(() => codeRef.current?.focus());
    } catch (err) {
      setError(apiError(err, c.auth.sendFailed));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setError(null);
    setBusy(true);
    try {
      await apiClient.verifyPhoneOtp({ phone, countryCode, code: value, locale, ...(declaredRole ? { declaredRole } : {}) });
      const user = await fetchUser();
      // The server saves the answer of sign-up on a new account only; an older one that never gave it keeps it too.
      if (declaredRole && user && !user.declaredRole) {
        await apiClient.updateUserProfile({ declaredRole }).then(fetchUser).catch(() => undefined);
      }
      if (user && !user.name) {
        setRole(user.declaredRole ?? null);
        setStep("profile");
      } else {
        onSuccess();
      }
    } catch (err) {
      setError(apiError(err, c.auth.codeWrong));
      setCode("");
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    if (fullName.trim().length < 2) {
      setError(c.auth.nameShort);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiClient.updateUserProfile({ name: fullName.trim(), ...(role ? { declaredRole: role } : {}) });
      if (role) rememberRole(role);
      await fetchUser();
      onSuccess();
    } catch (err) {
      setError(apiError(err, c.auth.saveFailed));
    } finally {
      setBusy(false);
    }
  };

  const errorLine = error ? (
    <p role="alert" className="v2-fade rounded-md bg-destructive-soft px-4 py-3 text-sm leading-relaxed text-destructive">
      {error}
    </p>
  ) : null;

  const footer = (label: string, disabled: boolean, icon?: React.ReactNode) => (
    <div className={cn("mt-auto flex flex-col gap-2 pt-3", !embedded && "max-lg:sticky max-lg:bottom-0 max-lg:-mx-5 max-lg:bg-background max-lg:px-5 max-lg:pb-6")}>
      <button
        type="submit"
        disabled={disabled}
        aria-busy={busy}
        className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-50"
      >
        {busy ? <Loader2 aria-hidden className="size-5 animate-spin" /> : icon}
        {label}
      </button>
    </div>
  );

  const heading = (title: string, body: React.ReactNode) => (
    <div className="flex flex-col gap-2">
      <H className="m-0 text-2xl font-bold leading-[1.35]">{title}</H>
      <p className="m-0 text-sm leading-[1.7] text-muted-foreground">{body}</p>
    </div>
  );

  if (step === "phone") {
    return (
      <form
        data-v2
        className="flex flex-1 flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          // Rendered in a portal (Sheet) beside other forms: never let the
          // submit bubble to a parent form through the React tree.
          e.stopPropagation();
          if (!busy) void send();
        }}
      >
        {heading(c.auth.phoneTitle, c.auth.phoneBody)}
        {errorLine}
        <div className="flex flex-col gap-2">
          <label htmlFor="otp-phone" className="text-[13px] font-semibold">
            {c.auth.phoneLabel}
          </label>
          <div className={cn(field, "flex items-center overflow-hidden")} dir="ltr">
            <select
              aria-label={c.auth.countryLabel}
              className="focus-ring h-full shrink-0 border-0 border-e border-border bg-background px-3 text-sm font-semibold text-foreground outline-none"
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
            <input
              id="otp-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              autoFocus={!embedded}
              required
              placeholder={countryCode === "EG" ? "010 1234 5678" : ""}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="h-full min-w-0 flex-1 border-0 bg-transparent px-4 text-lg font-semibold tracking-[.5px] text-foreground outline-none placeholder:font-normal placeholder:text-text-faint tabular"
            />
          </div>
          <p className="m-0 text-[13px] text-muted-foreground">
            {c.auth.countryHint}
            {countries.length > 0 ? ` ${name(countries.find((x) => x.code === countryCode))}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-lg bg-card px-4 py-3 text-[13px] leading-relaxed text-muted-foreground shadow-1">
          <MessageCircle aria-hidden className="size-[22px] shrink-0 text-success" strokeWidth={1.75} />
          {c.auth.privacyNote}
        </div>
        {footer(c.auth.sendCode, busy)}
      </form>
    );
  }

  if (step === "code") {
    const shown = `+${dial ?? ""} ${digits.replace(/^0/, "")}`.trim();
    const mm = `${Math.floor(resendIn / 60)}:${String(resendIn % 60).padStart(2, "0")}`;
    return (
      <form
        data-v2
        className="flex flex-1 flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          // Rendered in a portal (Sheet) beside other forms: never let the
          // submit bubble to a parent form through the React tree.
          e.stopPropagation();
          void verify();
        }}
      >
        {heading(
          c.auth.otpTitle,
          <>
            {c.auth.otpSent(sentBy)}{" "}
            <b dir="ltr" className="inline-block font-semibold text-foreground tabular">
              {shown}
            </b>{" "}
            ·{" "}
            <button type="button" onClick={() => setStep("phone")} className="focus-ring -my-3 inline-flex min-h-11 items-center rounded-xs px-1 align-middle font-semibold text-action-text">
              {c.auth.edit}
            </button>
          </>,
        )}
        {errorLine}
        {/* One real input (autofill, paste, screen readers) over six drawn boxes. */}
        <div className="relative mx-auto flex gap-2" dir="ltr">
          {Array.from({ length: 6 }, (_, i) => {
            const active = codeFocused && (i === code.length || (code.length === 6 && i === 5));
            return (
              <span
                key={i}
                aria-hidden
                className={cn(
                  "grid h-[58px] w-12 place-items-center rounded-md bg-card text-2xl font-bold tabular transition-[border-color,box-shadow] duration-200",
                  active ? "border-2 border-action shadow-focus" : "border-[1.5px] border-input",
                )}
              >
                {code[i] ?? ""}
              </span>
            );
          })}
          <input
            ref={codeRef}
            id="otp-code"
            aria-label={c.auth.otpTitle}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onFocus={() => setCodeFocused(true)}
            onBlur={() => setCodeFocused(false)}
            onChange={(e) => {
              const v = e.target.value
                .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
                .replace(/\D/g, "")
                .slice(0, 6);
              setCode(v);
              if (v.length === 6) void verify(v);
            }}
            className="absolute inset-0 size-full cursor-text bg-transparent text-transparent caret-transparent opacity-0"
          />
        </div>
        <div className="flex items-center justify-between gap-3 text-[13px] font-medium">
          {resendIn > 0 ? (
            <span className="text-muted-foreground">
              {c.auth.resendIn}{" "}
              <b className="font-semibold text-foreground tabular" dir="ltr">
                {mm}
              </b>
            </span>
          ) : (
            <button type="button" disabled={busy} onClick={() => void send()} className="focus-ring -my-3 min-h-11 rounded-xs font-semibold text-action-text">
              {c.auth.resend}
            </button>
          )}
          {smsAvailable && sentBy !== "sms" && (
            <button
              type="button"
              disabled={busy || resendIn > 0}
              onClick={() => void send("sms")}
              className="focus-ring -my-3 min-h-11 rounded-xs font-semibold text-action-text disabled:text-text-faint"
            >
              {c.auth.bySms}
            </button>
          )}
        </div>
        <p className="m-0 rounded-md bg-signal-soft px-3 py-3 text-[13px] leading-relaxed text-signal-soft-foreground">{c.auth.autofill}</p>
        {footer(c.auth.confirm, busy || code.length !== 6)}
      </form>
    );
  }

  return (
    <form
      data-v2
      className="flex flex-1 flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        // Rendered in a portal (Sheet) beside other forms: never let the
        // submit bubble to a parent form through the React tree.
        e.stopPropagation();
        if (!busy) void saveName();
      }}
    >
      {heading(c.auth.profileTitle, c.auth.profileBody)}
      {errorLine}
      <label className="flex flex-col gap-2 text-[13px] font-semibold">
        {c.auth.nameLabel}
        <input
          id="otp-name"
          autoFocus
          maxLength={100}
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="focus-ring h-12 rounded-md border-[1.5px] border-input bg-card px-3 text-[15px] font-normal text-foreground outline-none focus:border-action"
        />
      </label>
      {declaredRole || embedded ? null : <RoleChips value={role} onChange={setRole} />}
      {footer(c.auth.continue, busy)}
      <button type="button" onClick={onSuccess} className="focus-ring -mt-2 min-h-11 self-center rounded-xs text-sm font-semibold text-action-text">
        {c.auth.later}
      </button>
    </form>
  );
}
