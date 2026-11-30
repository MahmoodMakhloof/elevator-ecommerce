"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "react-hot-toast";
import * as z from "zod";

import { AuthAlert, AuthCard, FieldError } from "@/components/auth/AuthCard";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { canUsePortal } from "@/lib/portal-access";
import { useAuthStore } from "@/lib/store/auth.store";

const PASSWORD_MIN = 6;


/** The storefront hosts the join form and the legal pages. */
const STOREFRONT_URL = (process.env.NEXT_PUBLIC_STOREFRONT_URL || "https://montralift.com").replace(/\/+$/, "");

export default function LoginPage() {
  const router = useRouter();
  const login = useAuthStore((s) => s.login);
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);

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
      const { user } = useAuthStore.getState();

      // canUsePortal, not a TRADER check: cabin factories sign in here too.
      if (!canUsePortal(user?.role)) {
        void useAuthStore.getState().logout();
        setError(t.auth.login.onlyTraders);
        return;
      }

      toast.success(interpolate(t.auth.login.loginSuccess, { name: user?.name ?? "" }));
      // Client navigation: the authenticated user lives in (non-persisted) store state.
      router.push("/dashboard");
    } catch (err) {
      setError(getErrorMessage(err, t, t.auth.login.loginError));
    }
  };

  return (
    <AuthCard
      title={t.auth.login.title}
      subtitle={t.auth.login.subtitle}
      footer={
        <div className="flex flex-col items-center gap-2">
          <span>{t.auth.login.noAccount}</span>
          <a
            href={`${STOREFRONT_URL}/join`}
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            {t.auth.login.joinLink}
          </a>
          <span className="text-xs">
            <a href={`${STOREFRONT_URL}/privacy`} className="hover:underline">{t.auth.login.legalPrivacy}</a>
            {" · "}
            <a href={`${STOREFRONT_URL}/terms`} className="hover:underline">{t.auth.login.legalTerms}</a>
          </span>
        </div>
      }
    >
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
            className="text-start"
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
              className="rounded-sm text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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

        <Button type="submit" variant="electric" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <ButtonLoading />
              {t.auth.login.loggingIn}
            </>
          ) : (
            t.auth.login.loginBtn
          )}
        </Button>
      </form>
    </AuthCard>
  );
}
