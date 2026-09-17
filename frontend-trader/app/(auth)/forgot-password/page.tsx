"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "react-hot-toast";
import * as z from "zod";

import { AuthAlert, AuthCard, FieldError } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n";

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z.object({
        email: z.string().trim().min(1, t.validation.required).email(t.validation.invalidEmail),
      }),
    [t],
  );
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

  const onSubmit = async (data: FormData) => {
    setError(null);
    try {
      await apiClient.forgotPassword(data.email);
      setSubmitted(true);
      toast.success(t.auth.forgotPassword.sentToast);
    } catch (err) {
      setError(getErrorMessage(err, t));
    }
  };

  const backLink = (
    <Link
      href="/login"
      className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline"
    >
      <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
      {t.auth.forgotPassword.backToLogin}
    </Link>
  );

  return (
    <AuthCard title={t.auth.forgotPassword.title} subtitle={t.auth.forgotPassword.subtitle} footer={backLink}>
      {submitted ? (
        <AuthAlert tone="success" title={t.auth.forgotPassword.sentTitle}>
          {t.auth.forgotPassword.sentBody}
        </AuthAlert>
      ) : (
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
          <Button type="submit" variant="electric" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <ButtonLoading />
                {t.auth.forgotPassword.submitting}
              </>
            ) : (
              t.auth.forgotPassword.submit
            )}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
