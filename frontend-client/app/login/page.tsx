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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthExperience } from "@/components/auth/auth-experience";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { toast } from "react-hot-toast";
import {
  AlertCircle,
  ShieldCheck,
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
  // The validated ?redirect=, carried over when the visitor switches to sign-up.
  const [redirectParam, setRedirectParam] = useState<string | null>(null);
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
      // Only follow same-origin paths to prevent open redirects; see
      // safeRedirectPath for why a prefix regex is not enough.
      if (target) {
        const safe = safeRedirectPath(target, window.location.origin);
        setRedirect(safe ?? "/");
        setRedirectParam(safe);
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
    <AuthExperience mode="login">
      <div className="space-y-2">
        <h1 className="text-h1 text-foreground">{t.auth.login.title}</h1>
        <p className="text-body text-muted-foreground">{t.auth.login.subtitle}</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
        {error && (
          <motion.div
            initial={{ opacity: 0, y: reduceMotion ? 0 : -6 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          </motion.div>
        )}

        <div className="space-y-2">
          <Label htmlFor="email">{t.auth.login.email}</Label>
          <div className="relative" dir="ltr">
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              placeholder={t.auth.login.emailPlaceholder}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "email-error" : undefined}
              className="h-12 pe-10 text-start md:text-base rtl:placeholder:text-end"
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
            <p id="email-error" role="alert" className="text-small font-medium text-destructive">
              {t.auth.login.invalidEmail}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="password">{t.auth.login.password}</Label>
            <Link
              href="/forgot-password"
              className="-me-2 inline-flex min-h-11 items-center rounded px-2 text-small font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t.auth.login.forgotPassword}
            </Link>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t.auth.login.passwordPlaceholder}
              aria-invalid={!!errors.password}
              aria-describedby={
                [errors.password ? "password-error" : null, capsLock ? "password-capslock" : null]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              className="h-12 pe-12 md:text-base"
              onKeyUp={trackCapsLock}
              onKeyDown={trackCapsLock}
              {...passwordField}
              onBlur={(e) => {
                setCapsLock(false);
                passwordField.onBlur(e);
              }}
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
          {capsLock && (
            <p
              id="password-capslock"
              role="status"
              className="flex items-center gap-1.5 text-small font-medium text-warning"
            >
              <AlertCircle className="size-4" aria-hidden />
              {L("مفتاح Caps Lock مفعّل", "Caps Lock is on")}
            </p>
          )}
          {errors.password && (
            <p id="password-error" role="alert" className="text-small font-medium text-destructive">
              {t.auth.login.passwordRequired}
            </p>
          )}
        </div>

        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-small text-muted-foreground">
          <Checkbox
            checked={rememberEmail}
            onCheckedChange={(v) => setRememberEmail(v === true)}
          />
          {L("تذكر بريدي على هذا الجهاز", "Remember my email on this device")}
        </label>

        <Button
          type="submit"
          variant="electric"
          size="xl"
          className="group w-full"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="animate-spin" aria-hidden />
              {t.auth.login.loggingIn}
            </>
          ) : (
            <>
              {t.auth.login.loginBtn}
              <ArrowRight
                aria-hidden
                className="transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
              />
            </>
          )}
        </Button>
      </form>

      <div className="mt-8 flex items-center gap-3 text-caption text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        <ShieldCheck className="size-4 text-success" aria-hidden />
        <span>{L("اتصال آمن ومشفّر", "Secure encrypted connection")}</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <p className="mt-4 text-center text-small text-muted-foreground">
        {t.auth.login.noAccount}{" "}
        <Link
          href={redirectParam ? `/register?redirect=${encodeURIComponent(redirectParam)}` : "/register"}
          className="inline-flex min-h-11 items-center rounded px-1 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t.auth.login.signUp}
        </Link>
      </p>
    </AuthExperience>
  );
}
