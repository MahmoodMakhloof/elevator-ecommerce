"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import {
  Clock,
  TrendingUp,
  ShieldCheck,
  ArrowLeft,
  Check,
} from "lucide-react";

const schema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(6),
});

type RegisterForm = z.infer<typeof schema>;

export default function RegisterPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const { register: registerUser } = useAuthStore();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: RegisterForm) => {
    try {
      await registerUser(data);
      toast.success(t.auth.register.registerSuccess);
      router.push("/items");
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || t.auth.register.registerError
      );
    }
  };

  const valueProps = [
    {
      icon: Clock,
      title: L("وفّر وقتك", "Save your time"),
      desc: L("اطلب من عدة موردين في مكان واحد", "Order from many suppliers in one place"),
    },
    {
      icon: TrendingUp,
      title: L("أفضل الأسعار", "Best prices"),
      desc: L("قارن العروض واختر ما يناسبك", "Compare offers and pick what suits you"),
    },
    {
      icon: ShieldCheck,
      title: L("موردون موثوقون", "Verified suppliers"),
      desc: L("جميع الموردين مفحوصون ومعتمدون", "Every supplier is vetted and certified"),
    },
  ];

  const perks = [
    L("تسجيل مجاني بالكامل", "Completely free to join"),
    L("لا التزامات ولا رسوم خفية", "No commitments, no hidden fees"),
    L("ابدأ الطلب خلال دقائق", "Start ordering within minutes"),
  ];

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.05fr_1fr]">
      {/* Brand / value panel — ink depth */}
      <div className="relative hidden overflow-hidden bg-ink text-ink-foreground lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-transparent"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-24 size-[28rem] rounded-full bg-electric/20 blur-3xl ltr:-left-24 rtl:-right-24"
          aria-hidden
        />

        <div className="relative">
          <Link href="/" className="inline-flex">
            <MontraLogo
              wordmarkClassName="text-ink-foreground"
              markClassName="shadow-none"
            />
          </Link>
        </div>

        <div className="relative space-y-9">
          <div className="space-y-4">
            <Badge variant="electric" className="bg-electric/15">
              {L("انضم إلينا", "Join Montra")}
            </Badge>
            <h2 className="max-w-md text-3xl font-bold leading-tight tracking-tight xl:text-4xl">
              {L(
                "اطلب أسرع، احفظ مورديك المفضلين، وتابع مشاريعك.",
                "Order faster, save favorite suppliers, and track your projects."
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

          <ul className="space-y-2.5 rounded-xl border border-ink-foreground/15 bg-ink-foreground/5 p-5">
            {perks.map((perk) => (
              <li key={perk} className="flex items-center gap-2.5 text-sm">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success/20 text-success">
                  <Check className="size-3.5" />
                </span>
                <span className="text-ink-foreground/85">{perk}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-ink-foreground/60">
          © {new Date().getFullYear()} Montra Marketplace
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link href="/">
              <MontraLogo />
            </Link>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/">
                <ArrowLeft className="size-4 rtl:rotate-180" />
                {L("الرئيسية", "Home")}
              </Link>
            </Button>
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">
              {t.auth.register.title}
            </h1>
            <p className="text-muted-foreground">{t.auth.register.subtitle}</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="name">{t.auth.register.name}</Label>
              <Input
                id="name"
                autoComplete="name"
                placeholder={t.auth.register.namePlaceholder}
                aria-invalid={!!errors.name}
                {...register("name")}
              />
              {errors.name && (
                <p className="text-xs font-medium text-destructive">
                  {t.auth.register.nameRequired}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">{t.auth.register.email}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder={t.auth.register.emailPlaceholder}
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
              <Label htmlFor="phone">{t.auth.register.phone}</Label>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                placeholder={t.auth.register.phonePlaceholder}
                dir="ltr"
                className="text-start"
                aria-invalid={!!errors.phone}
                {...register("phone")}
              />
              {errors.phone && (
                <p className="text-xs font-medium text-destructive">
                  {t.auth.register.invalidPhone}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t.auth.register.password}</Label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                placeholder={t.auth.register.passwordPlaceholder}
                aria-invalid={!!errors.password}
                {...register("password")}
              />
              {errors.password && (
                <p className="text-xs font-medium text-destructive">
                  {t.auth.register.passwordTooShort}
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
              {isSubmitting
                ? t.auth.register.registering
                : t.auth.register.registerBtn}
            </Button>
          </form>

          <div className="mt-8 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            <ShieldCheck className="size-3.5 text-success" />
            <span>{L("بياناتك محمية", "Your data is protected")}</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {t.auth.register.haveAccount}{" "}
            <Link
              href="/login"
              className="font-semibold text-electric underline-offset-4 hover:underline"
            >
              {t.auth.register.signIn}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
