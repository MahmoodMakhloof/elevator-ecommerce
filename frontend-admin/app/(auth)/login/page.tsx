"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import axios from "axios";
import { useAuthStore } from "@/lib/store/auth.store";
import { staffHome } from "@/components/providers/auth-provider";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { KeyRound, Shield, ShieldCheck } from "lucide-react";
import { ButtonLoading } from "@/components/ui/loading";

const loginSchema = z.object({
  email: z.string().email("البريد الإلكتروني غير صالح"),
  password: z.string().min(6, "يجب ألا تقل كلمة المرور عن 6 أحرف"),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { login, completeTotpLogin, isLoading } = useAuthStore();
  const [error, setError] = useState<string | null>(null);
  // Set after a correct password for an admin with two-factor: the second step.
  const [challenge, setChallenge] = useState<string | null>(null);
  const [useRecovery, setUseRecovery] = useState(false);
  const [secondFactor, setSecondFactor] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const finishLogin = () => {
    const { user: loggedInUser } = useAuthStore.getState();

    if (loggedInUser?.role !== "ADMIN" && loggedInUser?.role !== "FINANCE") {
      toast.error("هذه اللوحة متاحة للمسؤولين فقط");
      void useAuthStore.getState().logout();
      return;
    }

    toast.success(`مرحبًا بعودتك، ${loggedInUser?.name || "مسؤول النظام"}!`);

    // login() already set the authenticated state in the store; a soft
    // navigation keeps it instead of discarding it and re-deriving it from
    // a fresh /auth/me round-trip immediately after we just proved it.
    router.push(staffHome());
  };

  const backToPassword = (message?: string) => {
    setChallenge(null);
    setSecondFactor("");
    setUseRecovery(false);
    if (message) setError(message);
  };

  const onSubmit = async (data: LoginFormData) => {
    setError(null);
    try {
      const pending = await login(data.email, data.password);
      if (pending) {
        // Correct password, but this admin has two-factor on: no session yet.
        setChallenge(pending.challengeToken);
        return;
      }
      finishLogin();
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : "تعذر تسجيل الدخول. يرجى المحاولة مرة أخرى.";
      toast.error(errorMessage);
      setError(errorMessage);
    }
  };

  const onSecondStep = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!challenge) return;
    setError(null);
    const value = secondFactor.trim();
    if (!value) {
      setError(useRecovery ? "رمز الاسترداد مطلوب" : "رمز التحقق مطلوب");
      return;
    }
    try {
      await completeTotpLogin(challenge, useRecovery ? { recoveryCode: value } : { code: value });
      finishLogin();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "تعذر التحقق. حاول مرة أخرى.";
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      const code = axios.isAxiosError(err) ? err.response?.data?.error : undefined;
      // A dead challenge (expired, or 5 wrong codes) cannot be retried: start over.
      if (code === "TOTP_CHALLENGE_EXPIRED" || code === "TOTP_CHALLENGE_LOCKED" || status === 429) {
        toast.error(message);
        backToPassword(message);
        return;
      }
      setSecondFactor("");
      toast.error(message);
      setError(message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-muted/20 to-background p-4">
      <Card className="w-full max-w-md border-2 shadow-2xl">
        <CardHeader className="space-y-1 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            {challenge ? <ShieldCheck className="h-8 w-8 text-primary" /> : <Shield className="h-8 w-8 text-primary" />}
          </div>
          <CardTitle className="text-2xl font-bold">
            {challenge ? "التحقق بخطوتين" : "تسجيل دخول الإدارة"}
          </CardTitle>
          <CardDescription>
            {challenge ? "خطوة أخيرة لتأكيد هويتك" : "أدخل بياناتك للوصول إلى لوحة الإدارة"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {challenge ? (
          <form onSubmit={onSecondStep} className="space-y-4">
            {error && (
              <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="second-factor">
                {useRecovery ? "رمز الاسترداد" : "رمز التحقق من تطبيق المصادقة"}
              </Label>
              <Input
                id="second-factor"
                dir="ltr"
                autoFocus
                autoComplete="one-time-code"
                inputMode={useRecovery ? "text" : "numeric"}
                maxLength={useRecovery ? 16 : 7}
                placeholder={useRecovery ? "XXXXX-XXXXX" : "123456"}
                className="text-center tracking-widest"
                value={secondFactor}
                onChange={(e) => setSecondFactor(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {useRecovery
                  ? "أدخل أحد رموز الاسترداد المحفوظة لديك. يُستخدم كل رمز مرة واحدة فقط."
                  : "افتح تطبيق المصادقة (Authenticator) وأدخل الرمز المكوّن من 6 أرقام."}
              </p>
            </div>
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? <ButtonLoading /> : "تأكيد ومتابعة"}
            </Button>
            <div className="flex items-center justify-between gap-2 text-sm">
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                onClick={() => {
                  setUseRecovery((v) => !v);
                  setSecondFactor("");
                  setError(null);
                }}
              >
                <KeyRound aria-hidden="true" />
                {useRecovery ? "استخدام رمز التطبيق" : "استخدام رمز استرداد"}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => backToPassword()}>
                رجوع
              </Button>
            </div>
          </form>
          ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {error && (
              <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">البريد الإلكتروني</Label>
              <Input
                id="email"
                type="email"
                dir="ltr"
                placeholder="admin@example.com"
                {...register("email")}
              />
              {errors.email && (
                <p className="text-sm text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">كلمة المرور</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                {...register("password")}
              />
              {errors.password && (
                <p className="text-sm text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full shadow-lg hover:shadow-xl transition-all duration-300"
              disabled={isLoading}
            >
              {isLoading ? <ButtonLoading /> : "تسجيل الدخول"}
            </Button>
          </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
