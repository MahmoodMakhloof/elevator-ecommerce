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
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";

const schema = z
  .object({
    password: z.string().min(10),
    confirmPassword: z.string().min(10),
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
    <div className="container flex min-h-[calc(100vh-7rem)] items-center justify-center px-3 py-7">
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
            {L("إعادة تعيين كلمة المرور", "Reset password")}
          </h1>
          <p className="text-muted-foreground">
            {L(
              "أدخل كلمة المرور الجديدة أدناه.",
              "Enter your new password below."
            )}
          </p>
        </div>

        {success ? (
          <div className="mt-8 rounded-md border border-success/30 bg-success-soft px-4 py-6 text-center text-sm text-success">
            <CheckCircle2 className="mx-auto mb-2 size-6" />
            <p className="font-medium">
              {L("تم التعيين بنجاح", "Reset successful")}
            </p>
            <p className="mt-1">
              {L("جارٍ توجيهك لتسجيل الدخول…", "Redirecting to login…")}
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
              <Label htmlFor="password">
                {L("كلمة المرور الجديدة", "New password")}
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  autoFocus
                  className="pe-10"
                  aria-invalid={!!errors.password}
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={
                    showPassword
                      ? L("إخفاء كلمة المرور", "Hide password")
                      : L("إظهار كلمة المرور", "Show password")
                  }
                  className="absolute top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring end-2"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs font-medium text-destructive">
                  {L("كلمة المرور قصيرة جدًا (10 أحرف على الأقل)", "Password is too short (minimum 10 characters)")}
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
                aria-invalid={!!errors.confirmPassword}
                {...register("confirmPassword")}
              />
              {errors.confirmPassword && (
                <p className="text-xs font-medium text-destructive">
                  {errors.confirmPassword.type === "custom"
                    ? L("كلمة المرور غير متطابقة", "Passwords do not match")
                    : L("كلمة المرور قصيرة جدًا (10 أحرف على الأقل)", "Password is too short (minimum 10 characters)")}
                </p>
              )}
            </div>
            <Button
              type="submit"
              variant="electric"
              size="lg"
              className="w-full"
              disabled={isSubmitting || !token}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {L("جارٍ الحفظ…", "Saving…")}
                </>
              ) : (
                L("إعادة التعيين", "Reset password")
              )}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
