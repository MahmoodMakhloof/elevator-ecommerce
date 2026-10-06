"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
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
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";

const schema = z
  .object({
    password: z.string().min(8),
    confirmPassword: z.string().min(8),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type ResetForm = z.infer<typeof schema>;

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetForm>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!token) {
      setError(L("رابط إعادة التعيين غير صالح", "Invalid reset link"));
    }
  }, [token, L]);

  const onSubmit = async (data: ResetForm) => {
    if (!token) return;
    setError(null);
    try {
      await apiClient.resetPassword(token, data.password);
      setSuccess(true);
      toast.success(
        L("تم إعادة تعيين كلمة المرور", "Password reset successfully")
      );
      setTimeout(() => router.push("/login"), 2000);
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          L("تعذر إعادة التعيين", "Could not reset password")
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
          {L("إعادة تعيين كلمة المرور", "Reset password")}
        </h1>
        <p className="text-body text-muted-foreground">
          {L(
            "أدخل كلمة المرور الجديدة أدناه.",
            "Enter your new password below."
          )}
        </p>
      </div>

      {success ? (
        <Card role="status" className="mt-8 border-success/30 bg-success-soft p-6 text-center text-success shadow-none">
          <CheckCircle2 className="mx-auto mb-3 size-8" aria-hidden />
          <p className="text-h3 font-semibold">
            {L("تم التعيين بنجاح", "Reset successful")}
          </p>
          <p className="mt-1 text-small">
            {L("جارٍ توجيهك لتسجيل الدخول…", "Redirecting to login…")}
          </p>
        </Card>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden />
              <AlertDescription>
                <p>{error}</p>
                <Link
                  href="/forgot-password"
                  className="mt-1 inline-flex min-h-11 items-center rounded font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {L("اطلب رابط جديد", "Request a new link")}
                </Link>
              </AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="password">
              {L("كلمة المرور الجديدة", "New password")}
            </Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                className="h-12 pe-12 md:text-base"
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? "password-error" : undefined}
                {...register("password")}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={
                  showPassword
                    ? L("إخفاء كلمة المرور", "Hide password")
                    : L("إظهار كلمة المرور", "Show password")
                }
                aria-pressed={showPassword}
                aria-controls="password"
                className="absolute end-0.5 top-1/2 size-11 -translate-y-1/2 text-muted-foreground hover:bg-transparent hover:text-foreground active:-translate-y-1/2"
              >
                {showPassword ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </Button>
            </div>
            {errors.password && (
              <p id="password-error" role="alert" className="text-small font-medium text-destructive">
                {L("كلمة المرور قصيرة جدًا (8 أحرف على الأقل)", "Password is too short (minimum 8 characters)")}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">
              {L("تأكيد كلمة المرور", "Confirm password")}
            </Label>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              className="h-12 md:text-base"
              aria-invalid={!!errors.confirmPassword}
              aria-describedby={errors.confirmPassword ? "confirmPassword-error" : undefined}
              {...register("confirmPassword")}
            />
            {errors.confirmPassword && (
              <p id="confirmPassword-error" role="alert" className="text-small font-medium text-destructive">
                {errors.confirmPassword.type === "custom"
                  ? L("كلمة المرور غير متطابقة", "Passwords do not match")
                  : L("كلمة المرور قصيرة جدًا", "Password is too short")}
              </p>
            )}
          </div>
          <Button
            type="submit"
            variant="electric"
            size="xl"
            className="w-full"
            disabled={isSubmitting || !token}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="animate-spin" aria-hidden />
                {L("جارٍ الحفظ…", "Saving…")}
              </>
            ) : (
              L("إعادة التعيين", "Reset password")
            )}
          </Button>
        </form>
      )}
    </AuthExperience>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
