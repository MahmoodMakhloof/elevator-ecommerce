"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";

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
    <div className="container flex min-h-[calc(100vh-7rem)] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-7 shadow-sm sm:p-9">
        <div className="mb-6">
          <Button variant="ghost" size="sm" asChild className="-ms-2">
            <Link href="/login">
              <ArrowLeft className="size-4 rtl:rotate-180" />
              {L("العودة لتسجيل الدخول", "Back to login")}
            </Link>
          </Button>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">
            {L("نسيت كلمة المرور؟", "Forgot password?")}
          </h1>
          <p className="text-muted-foreground">
            {L(
              "أدخل بريدك الإلكتروني وسنرسل لك رابطًا لإعادة التعيين.",
              "Enter your email and we'll send you a reset link."
            )}
          </p>
        </div>

        {submitted ? (
          <div className="mt-8 rounded-md border border-success/30 bg-success-soft px-4 py-6 text-center text-sm text-success">
            <CheckCircle2 className="mx-auto mb-2 size-6" />
            <p className="font-medium">
              {L("تحقق من بريدك الإلكتروني", "Check your email")}
            </p>
            <p className="mt-1">
              {L(
                "إذا كان الحساب موجودًا، فقد أرسلنا رابط إعادة تعيين كلمة المرور.",
                "If an account exists, we've sent a password reset link."
              )}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
            {error && (
              <div className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">
                {L("البريد الإلكتروني", "Email")}
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                placeholder={t.auth.login.emailPlaceholder}
                aria-invalid={!!errors.email}
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs font-medium text-destructive">
                  {L("بريد إلكتروني غير صالح", "Invalid email")}
                </p>
              )}
            </div>
            <Button
              type="submit"
              variant="electric"
              size="lg"
              className="w-full"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {L("جارٍ الإرسال…", "Sending…")}
                </>
              ) : (
                L("إرسال الرابط", "Send link")
              )}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
