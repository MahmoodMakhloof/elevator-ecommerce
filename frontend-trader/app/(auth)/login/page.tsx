"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "react-hot-toast";
import { Mail, Smartphone, Store } from "lucide-react";
import * as z from "zod";

import { AuthAlert, AuthCard, FieldError } from "@/components/auth/AuthCard";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { PhoneLoginForm } from "@/components/auth/PhoneLoginForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import { cn } from "@/lib/utils";
import { useV10 } from "@/lib/i18n/v10";
import { CHANGE_PASSWORD_HREF, looksTemporaryPassword } from "@/lib/temp-password";

const PASSWORD_MIN = 6;


/** The storefront hosts the join form and the legal pages. */
const STOREFRONT_URL = (process.env.NEXT_PUBLIC_STOREFRONT_URL || "https://montralift.com").replace(/\/+$/, "");

type Method = "phone" | "email";

/**
 * Sign-in, after A-Phone → A-Otp (docs/design/montra-v2): phone + WhatsApp code first
 * (as in the «مونترا للأعمال» app), e-mail + password as a secondary text link for
 * accounts without a linked phone. `?method=email` opens the e-mail form (e2e uses it:
 * #email, #password, submit «دخول»).
 */
export default function LoginPage() {
  const router = useRouter();
  const login = useAuthStore((s) => s.login);
  const { t } = useI18n();
  const v10 = useV10();
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<Method>("phone");

  useEffect(() => {
    // Read after mount (no useSearchParams: keeps the page statically renderable).
    if (new URLSearchParams(window.location.search).get("method") === "email") setMethod("email");
  }, []);

  /** Same checks for both methods: portal role, welcome, then the dashboard. */
  const finishSignIn = async (): Promise<boolean> => {
    const { user } = useAuthStore.getState();
    // canAccessDashboard, not a TRADER check: cabin factories and active team
    // members (SALES / ACCOUNTS, plain customer accounts) sign in here too.
    if (!useAuthStore.getState().canAccessDashboard()) {
      void useAuthStore.getState().logout();
      setError(t.auth.login.onlyTraders);
      return false;
    }
    toast.success(interpolate(t.auth.login.loginSuccess, { name: user?.name ?? "" }));
    // Client navigation: the authenticated user lives in (non-persisted) store state.
    router.push("/dashboard");
    return true;
  };

  const schema = useMemo(
    () =>
      z.object({
        email: z.string().trim().min(1, t.validation.required).email(t.validation.invalidEmail),
        password: z
          .string()
          .min(1, t.validation.required)
          .min(PASSWORD_MIN, interpolate(t.validation.passwordMin, { min: PASSWORD_MIN })),
      }),
    [t],
  );
  type LoginForm = z.infer<typeof schema>;

  // Validate on submit, not on blur. The first field is autofocused, so
  // blurring it to click something else (e.g. "forgot password") used to insert
  // a "required" message and push the rest of the form down BETWEEN mousedown
  // and mouseup — the browser then fired the click on the <form>, not the link,
  // and the first click on those controls did nothing.
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(schema), mode: "onSubmit", reValidateMode: "onChange" });

  const onSubmit = async (data: LoginForm) => {
    setError(null);
    try {
      await login(data.email, data.password);
      const ok = await finishSignIn();
      // Accounts opened by a partner approval get an emailed temporary password (no API flag yet).
      if (ok && looksTemporaryPassword(data.password)) {
        toast(
          (tt) => (
            <span className="flex flex-col gap-2">
              <span>{v10.tempPassword}</span>
              <Link href={CHANGE_PASSWORD_HREF} onClick={() => toast.dismiss(tt.id)} className="font-semibold text-action-text underline-offset-4 hover:underline">
                {v10.tempPasswordCta}
              </Link>
            </span>
          ),
          { duration: 12_000, id: "temp-password" },
        );
      }
    } catch (err) {
      setError(getErrorMessage(err, t, t.auth.login.loginError));
    }
  };

  const chooseMethod = (next: Method) => {
    setError(null);
    setMethod(next);
    // Keep ?method= in step with the form (e2e and bookmarks open /login?method=email).
    const url = new URL(window.location.href);
    if (next === "email") url.searchParams.set("method", "email");
    else url.searchParams.delete("method");
    window.history.replaceState(null, "", url.toString());
  };

  const linkClass =
    "inline-flex min-h-11 items-center gap-2 rounded text-sm font-medium text-action-text underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  const footer = (
    <div className="flex flex-col items-center gap-1">
      <span>{t.auth.login.joinPrompt}</span>
      <a href={`${STOREFRONT_URL}/join`} className={linkClass}>
        <Store className="size-5" strokeWidth={1.75} aria-hidden="true" />
        {t.auth.login.joinLink}
      </a>
      <span className="flex items-center gap-3 text-xs">
        <a href={`${STOREFRONT_URL}/privacy`} className="inline-flex min-h-11 items-center hover:underline">
          {t.auth.login.legalPrivacy}
        </a>
        <span aria-hidden="true">·</span>
        <a href={`${STOREFRONT_URL}/terms`} className="inline-flex min-h-11 items-center hover:underline">
          {t.auth.login.legalTerms}
        </a>
      </span>
    </div>
  );

  // Phone first (A-Phone → A-Otp); e-mail + password is a secondary text link.
  if (method === "phone") {
    return (
      <AuthCard footer={footer}>
        <PhoneLoginForm
          error={error}
          onSignedIn={async () => void (await finishSignIn())}
          secondary={
            <button type="button" className={cn(linkClass, "self-center")} onClick={() => chooseMethod("email")}>
              <Mail className="size-5" strokeWidth={1.75} aria-hidden="true" />
              {t.auth.login.useEmail}
            </button>
          }
        />
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t.auth.login.emailTitle} subtitle={t.auth.login.emailBody} footer={footer}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
        {error ? <AuthAlert>{error}</AuthAlert> : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="email">{t.auth.login.email}</Label>
          <Input
            id="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            autoFocus
            className="h-12 text-start"
            placeholder={t.auth.login.emailPlaceholder}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "email-error" : undefined}
            {...register("email")}
          />
          <FieldError id="email-error">{errors.email?.message}</FieldError>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="password">{t.auth.login.password}</Label>
            <Link
              href="/forgot-password"
              className="inline-flex min-h-11 items-center rounded text-[13px] font-medium text-action-text underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t.auth.login.forgotPassword}
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder={t.auth.login.passwordPlaceholder}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-error" : undefined}
            {...register("password")}
          />
          <FieldError id="password-error">{errors.password?.message}</FieldError>
        </div>

        <Button type="submit" variant="electric" size="xl" className="h-[54px] w-full" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <ButtonLoading />
              {t.auth.login.loggingIn}
            </>
          ) : (
            t.auth.login.loginBtn
          )}
        </Button>
        <button type="button" className={cn(linkClass, "self-center")} onClick={() => chooseMethod("phone")}>
          <Smartphone className="size-5" strokeWidth={1.75} aria-hidden="true" />
          {t.auth.login.usePhone}
        </button>
      </form>
    </AuthCard>
  );
}
