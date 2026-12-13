"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "react-hot-toast";
import * as z from "zod";

import { AuthAlert, AuthCard, FieldError } from "@/components/auth/AuthCard";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";

const PASSWORD_MIN = 10;

function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const schema = useMemo(() => {
    const password = z
      .string()
      .min(1, t.validation.required)
      .min(PASSWORD_MIN, interpolate(t.validation.passwordMin, { min: PASSWORD_MIN }));
    return z
      .object({ password, confirmPassword: z.string().min(1, t.validation.required) })
      .refine((d) => d.password === d.confirmPassword, {
        message: t.validation.passwordsMismatch,
        path: ["confirmPassword"],
      });
  }, [t]);
  type FormData = z.infer<typeof schema>;

  // Validate on submit, not on blur. The first field is autofocused, so
  // blurring it to click something else (e.g. "forgot password") used to insert
  // a "required" message and push the rest of the form down BETWEEN mousedown
  // and mouseup — the browser then fired the click on the <form>, not the link,
  // and the first click on those controls did nothing.
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema), mode: "onSubmit", reValidateMode: "onChange" });

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => router.push("/login"), 2000);
    return () => clearTimeout(timer);
  }, [success, router]);

  const onSubmit = async (data: FormData) => {
    if (!token) return;
    setError(null);
    try {
      await apiClient.resetPassword(token, data.password);
      setSuccess(true);
      toast.success(t.auth.resetPassword.successToast);
    } catch (err) {
      setError(getErrorMessage(err, t));
    }
  };

  const backLink = (
    <Link href="/login" className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline">
      <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
      {t.auth.resetPassword.backToLogin}
    </Link>
  );

  if (!token) {
    return (
      <AuthCard title={t.auth.resetPassword.title} footer={backLink}>
        <div className="flex flex-col gap-4">
          <AuthAlert>{t.auth.resetPassword.invalidLink}</AuthAlert>
          <Button asChild variant="outline" className="w-full">
            <Link href="/forgot-password">{t.auth.resetPassword.requestNewLink}</Link>
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t.auth.resetPassword.title} subtitle={t.auth.resetPassword.subtitle} footer={backLink}>
      {success ? (
        <AuthAlert tone="success" title={t.auth.resetPassword.successTitle}>
          {t.auth.resetPassword.successBody}
        </AuthAlert>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
          {error ? <AuthAlert>{error}</AuthAlert> : null}
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">{t.auth.resetPassword.newPassword}</Label>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              autoFocus
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "password-error" : undefined}
              {...register("password")}
            />
            <FieldError id="password-error">{errors.password?.message}</FieldError>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirmPassword">{t.auth.resetPassword.confirmPassword}</Label>
            <PasswordInput
              id="confirmPassword"
              autoComplete="new-password"
              aria-invalid={!!errors.confirmPassword}
              aria-describedby={errors.confirmPassword ? "confirm-error" : undefined}
              {...register("confirmPassword")}
            />
            <FieldError id="confirm-error">{errors.confirmPassword?.message}</FieldError>
          </div>
          <Button type="submit" variant="electric" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <ButtonLoading />
                {t.auth.resetPassword.submitting}
              </>
            ) : (
              t.auth.resetPassword.submit
            )}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
