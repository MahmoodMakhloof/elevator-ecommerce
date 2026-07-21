"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion, useReducedMotion } from "framer-motion";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  BusinessShowcase,
  BusinessSummaryMobile,
} from "@/components/auth/business-showcase";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import {
  AlertCircle,
  ShieldCheck,
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Loader2,
  ArrowRight,
} from "lucide-react";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

type LoginForm = z.infer<typeof schema>;

const REMEMBERED_EMAIL_KEY = "montra-remembered-email";

export default function LoginPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const reduceMotion = useReducedMotion();

  const [redirect, setRedirect] = useState<string>("/items");
  const { login } = useAuthStore();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(schema), mode: "onTouched" });

  const passwordField = register("password");
  const emailValue = watch("email") ?? "";
  const emailLooksValid = schema.shape.email.safeParse(emailValue).success;

  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const target = sp.get("redirect");
      // Only follow same-origin relative paths to prevent open redirects:
      // reject "//host" and "/\host" (URL parsers normalize \ to /).
      if (target) {
        const isSafe = /^\/(?![/\\])/.test(target);
        setRedirect(isSafe ? target : "/");
      } else {
        setRedirect("/items");
      }
    } catch {
      setRedirect("/items");
    }
  }, []);

  // Prefill the email the buyer asked us to remember last time.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (saved) {
        setValue("email", saved);
        setRememberEmail(true);
      }
    } catch {
      /* storage unavailable — start blank */
    }
  }, [setValue]);

  const onSubmit = async (data: LoginForm) => {
    setError(null);
    try {
      await login(data.email, data.password);
      try {
        if (rememberEmail) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, data.email);
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      } catch {
        /* storage unavailable — skip */
      }
      toast.success(t.auth.login.loginSuccess);
      router.push(redirect);
    } catch (err: any) {
      setError(err?.response?.data?.message || t.auth.login.invalidCredentials);
    }
  };

  const trackCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(e.getModifierState?.("CapsLock") ?? false);
  };

  return (
    <div className="grid bg-background lg:min-h-[calc(100vh-7rem)] lg:grid-cols-[1fr_minmax(30rem,34rem)]">
      <BusinessShowcase />

      {/* ── Form panel ─────────────────────────────────────────────────── */}
      <div className="flex flex-col bg-surface px-4 py-8 sm:px-6 lg:bg-background lg:px-8 lg:py-10">
        <div className="mx-auto w-full max-w-md lg:hidden">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/">
              <ArrowLeft className="size-4 rtl:rotate-180" />
              {L("الرئيسية", "Home")}
            </Link>
          </Button>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <div className="rounded-lg border border-border bg-card p-7 shadow-sm sm:p-9">
            <div className="space-y-2">
              <h1 className="text-3xl font-bold tracking-tight">
                {t.auth.login.title}
              </h1>
              <p className="text-muted-foreground">{t.auth.login.subtitle}</p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
              {error && (
                <motion.div
                  role="alert"
                  initial={{ opacity: 0, y: reduceMotion ? 0 : -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{error}</span>
                </motion.div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">{t.auth.login.email}</Label>
                <div className="relative">
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    placeholder={t.auth.login.emailPlaceholder}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? "email-error" : undefined}
                    className="pe-10"
                    {...register("email")}
                  />
                  {emailLooksValid && (
                    <Check
                      aria-hidden
                      className="absolute top-1/2 size-4 -translate-y-1/2 text-success end-3"
                    />
                  )}
                </div>
                {errors.email && (
                  <p
                    id="email-error"
                    className="text-xs font-medium text-destructive"
                  >
                    {t.auth.login.invalidEmail}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">{t.auth.login.password}</Label>
                  <Link
                    href="/forgot-password"
                    className="rounded text-xs font-medium text-electric underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t.auth.login.forgotPassword}
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder={t.auth.login.passwordPlaceholder}
                    aria-invalid={!!errors.password}
                    aria-describedby={
                      errors.password ? "password-error" : undefined
                    }
                    className="pe-10"
                    onKeyUp={trackCapsLock}
                    onKeyDown={trackCapsLock}
                    {...passwordField}
                    onBlur={(e) => {
                      setCapsLock(false);
                      passwordField.onBlur(e);
                    }}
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
                {capsLock && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-warning">
                    <AlertCircle className="size-3.5" />
                    {L("مفتاح Caps Lock مفعّل", "Caps Lock is on")}
                  </p>
                )}
                {errors.password && (
                  <p
                    id="password-error"
                    className="text-xs font-medium text-destructive"
                  >
                    {t.auth.login.passwordRequired}
                  </p>
                )}
              </div>

              <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm text-muted-foreground">
                <Checkbox
                  checked={rememberEmail}
                  onCheckedChange={(v) => setRememberEmail(v === true)}
                />
                {L("تذكر بريدي على هذا الجهاز", "Remember my email on this device")}
              </label>

              <Button
                type="submit"
                variant="electric"
                size="lg"
                className="group w-full"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {t.auth.login.loggingIn}
                  </>
                ) : (
                  <>
                    {t.auth.login.loginBtn}
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-8 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              <ShieldCheck className="size-3.5 text-success" />
              <span>{L("اتصال آمن ومشفّر", "Secure encrypted connection")}</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <p className="mt-6 text-center text-sm text-muted-foreground">
              {t.auth.login.noAccount}{" "}
              <Link
                href="/register"
                className="rounded font-semibold text-electric underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t.auth.login.signUp}
              </Link>
            </p>
          </div>

          <BusinessSummaryMobile />

        </div>
      </div>
    </div>
  );
}
