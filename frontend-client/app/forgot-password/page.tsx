"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthExperience } from "@/components/auth/auth-experience";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

const schema = z.object({
  email: z.string().email(),
});

type ForgotForm = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: ForgotForm) => {
    setError(null);
    try {
      await apiClient.forgotPassword(data.email);
      setSubmitted(true);
      toast.success(L("تم إرسال رابط إعادة التعيين", "Reset link sent"));
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          L("تعذر إرسال الرابط", "Could not send reset link")
      );
    }
  };

  return (
    <AuthExperience
      mode="recover"
      back={{ href: "/login", label: L("العودة لتسجيل الدخول", "Back to login") }}
    >

      <div className="space-y-2">
        <h1 className="text-h1 text-foreground">
          {L("نسيت كلمة المرور؟", "Forgot password?")}
        </h1>
        <p className="text-body text-muted-foreground">
          {L(
            "أدخل بريدك الإلكتروني وسنرسل لك رابطًا لإعادة التعيين.",
            "Enter your email and we'll send you a reset link."
          )}
        </p>
      </div>

      {submitted ? (
        <Card role="status" className="mt-8 border-success/30 bg-success-soft p-6 text-center text-success shadow-none">
          <CheckCircle2 className="mx-auto mb-3 size-8" aria-hidden />
          <p className="text-h3 font-semibold">
            {L("تحقق من بريدك الإلكتروني", "Check your email")}
          </p>
          <p className="mt-1 text-small">
            {L(
              "إذا كان الحساب موجودًا، فقد أرسلنا رابط إعادة تعيين كلمة المرور.",
              "If an account exists, we've sent a password reset link."
            )}
          </p>
        </Card>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">
              {L("البريد الإلكتروني", "Email")}
            </Label>
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              placeholder={t.auth.login.emailPlaceholder}
              dir="ltr"
              className="h-12 text-start md:text-base rtl:placeholder:text-end"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "email-error" : undefined}
              {...register("email")}
            />
            {errors.email && (
              <p id="email-error" role="alert" className="text-small font-medium text-destructive">
                {L("بريد إلكتروني غير صالح", "Invalid email")}
              </p>
            )}
          </div>
          <Button
            type="submit"
            variant="electric"
            size="xl"
            className="w-full"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="animate-spin" aria-hidden />
                {L("جارٍ الإرسال…", "Sending…")}
              </>
            ) : (
              L("إرسال الرابط", "Send link")
            )}
          </Button>
        </form>
      )}
    </AuthExperience>
  );
}
