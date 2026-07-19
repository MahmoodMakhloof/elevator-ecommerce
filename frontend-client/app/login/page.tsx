"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import {
  AlertCircle,
  ShieldCheck,
  Zap,
  Users,
  ArrowLeft,
  Star,
  Eye,
  EyeOff,
} from "lucide-react";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

type LoginForm = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [redirect, setRedirect] = useState<string>("/items");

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

  const { login } = useAuthStore();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: LoginForm) => {
    setError(null);
    try {
      await login(data.email, data.password);
      toast.success(t.auth.login.loginSuccess);
      router.push(redirect);
    } catch (err: any) {
      setError(
        err?.response?.data?.message || t.auth.login.invalidCredentials
      );
    }
  };

  const valueProps = [
    {
      icon: Users,
      title: L("250+ مورد معتمد", "250+ verified suppliers"),
      desc: L("موردون مفحوصون لقطع غيار المصاعد", "Vetted elevator parts traders"),
    },
    {
      icon: Zap,
      title: L("عروض تنافسية", "Competitive quotes"),
      desc: L("قارن العروض واختر الأفضل لمشروعك", "Compare bids and pick the best"),
    },
    {
      icon: ShieldCheck,
      title: L("جودة مضمونة", "Quality guaranteed"),
      desc: L("توثيق كامل وضمان على القطع", "Full documentation and warranty"),
    },
  ];

  const trustStats = [
    { value: "12k+", label: L("قطعة غيار", "spare parts") },
    { value: "250+", label: L("مورد", "suppliers") },
    { value: "24/7", label: L("دعم", "support") },
  ];

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.05fr_1fr]">
      {/* Brand / value panel — ink depth */}
      <div className="relative hidden overflow-hidden border-e border-border bg-ink text-ink-foreground lg:flex lg:flex-col lg:justify-center lg:gap-12 lg:p-12 xl:p-14">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-transparent"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -top-24 size-[28rem] rounded-full bg-electric/20 blur-3xl ltr:-right-24 rtl:-left-24"
          aria-hidden
        />

        <div className="relative space-y-9">
          <div className="space-y-4">
            <Badge variant="electric" className="bg-electric/15">
              {L("منصة B2B", "B2B marketplace")}
            </Badge>
            <h2 className="max-w-md text-3xl font-bold leading-tight tracking-tight xl:text-4xl">
              {L(
                "الطريقة الذكية لتوريد قطع غيار المصاعد.",
                "The smart way to source elevator parts."
              )}
            </h2>
          </div>

          <ul className="space-y-5">
            {valueProps.map(({ icon: Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-4">
                <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg border border-ink-foreground/15 bg-ink-foreground/10 backdrop-blur">
                  <Icon className="size-5 text-electric" />
                </div>
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="text-sm text-ink-foreground/70">{desc}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex divide-x divide-ink-foreground/15 rounded-xl border border-ink-foreground/15 bg-ink-foreground/5 p-1 rtl:divide-x-reverse">
            {trustStats.map((s) => (
              <div key={s.label} className="flex-1 px-4 py-3 text-center">
                <div className="text-xl font-bold tracking-tight">{s.value}</div>
                <div className="text-xs text-ink-foreground/65">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-between text-xs text-ink-foreground/60">
          <span>© {new Date().getFullYear()} Montra Marketplace</span>
          <span className="inline-flex items-center gap-1">
            <Star className="size-3.5 fill-warning text-warning" />
            4.9 / 5
          </span>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-surface px-4 py-10 sm:px-6 lg:bg-background lg:px-8">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center justify-end lg:hidden">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/">
                <ArrowLeft className="size-4 rtl:rotate-180" />
                {L("الرئيسية", "Home")}
              </Link>
            </Button>
          </div>

          <div className="rounded-lg border border-border bg-card p-7 shadow-sm sm:p-9">
          <div className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">
              {t.auth.login.title}
            </h1>
            <p className="text-muted-foreground">{t.auth.login.subtitle}</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">{t.auth.login.email}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder={t.auth.login.emailPlaceholder}
                aria-invalid={!!errors.email}
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs font-medium text-destructive">
                  {t.auth.login.invalidEmail}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">{t.auth.login.password}</Label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-electric underline-offset-4 hover:underline"
                >
                  {L("نسيت كلمة المرور؟", "Forgot password?")}
                </Link>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder={t.auth.login.passwordPlaceholder}
                  aria-invalid={!!errors.password}
                  className="pe-10"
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
                  {t.auth.login.passwordRequired}
                </p>
              )}
            </div>
            <Button
              type="submit"
              variant="electric"
              size="lg"
              className="w-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? t.auth.login.loggingIn : t.auth.login.loginBtn}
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
              className="font-semibold text-electric underline-offset-4 hover:underline"
            >
              {t.auth.login.signUp}
            </Link>
          </p>
          </div>
        </div>
      </div>
    </div>
  );
}
