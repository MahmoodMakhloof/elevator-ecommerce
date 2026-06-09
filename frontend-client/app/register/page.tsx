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
import { Clock, TrendingUp, ShieldCheck } from "lucide-react";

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
              {L("انضم إلينا", "Join Montra")}
            </Badge>
            <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">
              {L(
                "اطلب أسرع، احفظ مورديك المفضلين، وتابع مشاريعك.",
                "Order faster, save favorite suppliers, and track your projects."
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
              {t.auth.register.title}
            </h1>
            <p className="text-muted-foreground">{t.auth.register.subtitle}</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="name">{t.auth.register.name}</Label>
              <Input
                id="name"
                placeholder={t.auth.register.namePlaceholder}
                {...register("name")}
              />
              {errors.name && (
                <p className="text-xs text-destructive">
                  {t.auth.register.nameRequired}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">{t.auth.register.email}</Label>
              <Input
                id="email"
                type="email"
                placeholder={t.auth.register.emailPlaceholder}
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-destructive">
                  {t.auth.login.invalidEmail}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">{t.auth.register.phone}</Label>
              <Input
                id="phone"
                placeholder={t.auth.register.phonePlaceholder}
                dir="ltr"
                {...register("phone")}
              />
              {errors.phone && (
                <p className="text-xs text-destructive">
                  {t.auth.register.invalidPhone}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t.auth.register.password}</Label>
              <Input
                id="password"
                type="password"
                placeholder={t.auth.register.passwordPlaceholder}
                {...register("password")}
              />
              {errors.password && (
                <p className="text-xs text-destructive">
                  {t.auth.register.passwordTooShort}
                </p>
              )}
            </div>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? t.auth.register.registering
                : t.auth.register.registerBtn}
            </Button>
          </form>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            {t.auth.register.haveAccount}{" "}
            <Link
              href="/login"
              className="font-semibold text-primary hover:underline"
            >
              {t.auth.register.signIn}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
