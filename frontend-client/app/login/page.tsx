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
import { MontraLogo } from "@/components/brand/MontraLogo";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import { AlertCircle, ShieldCheck, Zap, Users } from "lucide-react";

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
      setRedirect(sp.get("redirect") || "/items");
    } catch {
      setRedirect("/items");
    }
  }, []);

  const { login } = useAuthStore();
  const [error, setError] = useState<string | null>(null);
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

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand / value panel */}
      <div className="relative hidden overflow-hidden bg-primary text-primary-foreground lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="bg-engineered-grid-light absolute inset-0 opacity-60" />
        <div className="relative">
          <Link href="/">
            <MontraLogo
              wordmarkClassName="text-primary-foreground"
              markClassName="bg-white/15 text-primary-foreground shadow-none"
            />
          </Link>
        </div>
        <div className="relative space-y-8">
          <div className="space-y-3">
            <Badge className="border-0 bg-white/15 text-primary-foreground">
              {L("منصة B2B", "B2B marketplace")}
            </Badge>
            <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">
              {L(
                "الطريقة الذكية لتوريد قطع غيار المصاعد.",
                "The smart way to source elevator parts."
              )}
            </h2>
          </div>
          <ul className="space-y-5">
            {valueProps.map(({ icon: Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-3.5">
                <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <Icon className="size-5" />
                </div>
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="text-sm text-primary-foreground/75">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-primary-foreground/60">
          © {new Date().getFullYear()} Montra Marketplace
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Link href="/">
              <MontraLogo />
            </Link>
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {t.auth.login.title}
            </h1>
            <p className="text-muted-foreground">{t.auth.login.subtitle}</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
            {error && (
              <div className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">{t.auth.login.email}</Label>
              <Input
                id="email"
                type="email"
                placeholder={t.auth.login.emailPlaceholder}
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-destructive">
                  {t.auth.login.invalidEmail}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">{t.auth.login.password}</Label>
              </div>
              <Input
                id="password"
                type="password"
                placeholder={t.auth.login.passwordPlaceholder}
                {...register("password")}
              />
              {errors.password && (
                <p className="text-xs text-destructive">
                  {t.auth.login.passwordRequired}
                </p>
              )}
            </div>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? t.auth.login.loggingIn : t.auth.login.loginBtn}
            </Button>
          </form>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            {t.auth.login.noAccount}{" "}
            <Link
              href="/register"
              className="font-semibold text-primary hover:underline"
            >
              {t.auth.login.signUp}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
