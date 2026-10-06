"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { AuthExperience } from "@/components/auth/auth-experience";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import { safeRedirectPath } from "@/lib/safe-redirect";
import {
  ShieldCheck,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";

const schema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(8),
});

type RegisterForm = z.infer<typeof schema>;

const noSubscribe = () => () => {};
function readRedirect(): string | null {
  try {
    const target = new URLSearchParams(window.location.search).get("redirect");
    return safeRedirectPath(target, window.location.origin);
  } catch {
    return null;
  }
}

export default function RegisterPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const { register: registerUser } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  // Where to go after signing up — e.g. back to the studio that asked for an
  // account. Same-origin paths only (see safeRedirectPath), as on /login.
  // Read from the URL on the client only; the server render has no target.
  const redirect = useSyncExternalStore(noSubscribe, readRedirect, () => null);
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
      router.push(redirect ?? "/items");
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || t.auth.register.registerError
      );
    }
  };

  return (
    <AuthExperience mode="register">
      <div className="space-y-2">
        <h1 className="text-h1 text-foreground">{t.auth.register.title}</h1>
        <p className="text-body text-muted-foreground">{t.auth.register.subtitle}</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="name">{t.auth.register.name}</Label>
          <Input
            id="name"
            autoComplete="name"
            autoCapitalize="words"
            placeholder={t.auth.register.namePlaceholder}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "name-error" : undefined}
            className="h-12 md:text-base"
            {...register("name")}
          />
          {errors.name && (
            <p id="name-error" role="alert" className="text-small font-medium text-destructive">
              {t.auth.register.nameRequired}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">{t.auth.register.email}</Label>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={t.auth.register.emailPlaceholder}
            dir="ltr"
            className="h-12 text-start md:text-base rtl:placeholder:text-end"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "email-error" : undefined}
            {...register("email")}
          />
          {errors.email && (
            <p id="email-error" role="alert" className="text-small font-medium text-destructive">
              {t.auth.login.invalidEmail}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">{t.auth.register.phone}</Label>
          <Input
            id="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={t.auth.register.phonePlaceholder}
            dir="ltr"
            className="h-12 text-start md:text-base rtl:placeholder:text-end"
            aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? "phone-error" : undefined}
            {...register("phone")}
          />
          {errors.phone && (
            <p id="phone-error" role="alert" className="text-small font-medium text-destructive">
              {t.auth.register.invalidPhone}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">{t.auth.register.password}</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t.auth.register.passwordPlaceholder}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "password-error" : undefined}
              className="h-12 pe-12 md:text-base"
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
              {t.auth.register.passwordTooShort}
            </p>
          )}
        </div>
        <Button
          type="submit"
          variant="electric"
          size="xl"
          className="w-full"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="animate-spin" aria-hidden />
              {t.auth.register.registering}
            </>
          ) : (
            t.auth.register.registerBtn
          )}
        </Button>
      </form>

      <div className="mt-8 flex items-center gap-3 text-caption text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        <ShieldCheck className="size-4 text-success" aria-hidden />
        <span>{L("بياناتك محمية", "Your data is protected")}</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <p className="mt-4 text-center text-small text-muted-foreground">
        {t.auth.register.haveAccount}{" "}
        <Link
          href={redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : "/login"}
          className="inline-flex min-h-11 items-center rounded px-1 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t.auth.register.signIn}
        </Link>
      </p>
    </AuthExperience>
  );
}
