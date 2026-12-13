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
import { AuthShell, FloorsArt, useLeaveAuth } from "@/components/auth/AuthShell";
import { PhoneOtpLogin } from "@/components/market/PhoneOtpLogin";
import { VerifyEmailCard } from "@/components/account/VerifyEmailCard";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";
import { rememberRole, type SignupRole } from "@/lib/home/role";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { Building, Building2, Eye, EyeOff, Loader2, Wrench } from "lucide-react";

const schema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(10),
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
  const { t } = useI18n();
  const { register: registerUser } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const c = useV2();
  const [stage, setStage] = useState<"who" | "phone">("who");
  const [method, setMethod] = useState<"phone" | "email">("phone");
  const [role, setRole] = useState<SignupRole>("TECHNICIAN");
  const [otpStep, setOtpStep] = useState(1);
  // After an email sign-up: «أدخل رمز التحقق المرسل لبريدك» (skippable; only phone linking waits for it).
  const [verifyEmail, setVerifyEmail] = useState(false);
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

  const leave = useLeaveAuth(redirect);
  // Back inside sign-up returns to «من أنت؟», never to another page.
  const backToWho = () => {
    setStage("who");
    setMethod("phone");
    setOtpStep(1);
  };
  // Technicians and companies continue to verification (A-Verify) and keep ?redirect= for after it.
  const nextAfterSignup = (fallback: string) =>
    role === "TECHNICIAN" || role === "COMPANY"
      ? `/profile/verification?type=${role}${redirect ? `&redirect=${encodeURIComponent(redirect)}` : ""}`
      : redirect ?? fallback;

  const onSubmit = async (data: RegisterForm) => {
    try {
      await registerUser(data);
      toast.success(t.auth.register.registerSuccess);
      rememberRole(role);
      // The email sign-up has no role field: save the «من أنت؟» answer on the new account (best effort).
      void apiClient.updateUserProfile({ declaredRole: role }).catch(() => undefined);
      setVerifyEmail(true);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || t.auth.register.registerError
      );
    }
  };

  const finish = () => {
    rememberRole(role);
    router.push(nextAfterSignup("/"));
  };

  const roleCard = (key: SignupRole, [title, sub]: [string, string], Icon: typeof Wrench) => {
    const on = role === key;
    return (
      <button
        key={key}
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => setRole(key)}
        className={cn(
          "focus-ring press flex w-full items-center gap-4 rounded-lg p-4 text-start",
          on ? "border-2 border-action bg-action-soft" : "border-[1.5px] border-border-strong bg-card",
        )}
      >
        <span className={cn("grid size-12 shrink-0 place-items-center rounded-md", on ? "bg-card text-action-text" : "bg-divider text-muted-foreground")}>
          <Icon aria-hidden className="size-6" strokeWidth={1.75} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-base font-semibold">{title}</span>
          <span className="text-[13px] text-muted-foreground">{sub}</span>
        </span>
        {on ? <span className="text-xs font-semibold text-action-text">{c.auth.selected}</span> : null}
      </button>
    );
  };

  if (stage === "who") {
    return (
      <AuthShell onBack={leave}>
        <div className="flex flex-1 flex-col gap-3" data-v2>
          {/* Phones: the navy welcome band of A-Welcome (desktop shows it beside the form). */}
          <div className="relative -mx-5 -mt-2 mb-2 flex flex-col gap-4 overflow-hidden bg-ink px-6 pb-8 pt-6 text-white lg:hidden">
            <FloorsArt className="pointer-events-none absolute -start-2 top-2 h-[200px] w-[160px] opacity-90 ltr:-scale-x-100" />
            <p className="relative m-0 max-w-[250px] text-[26px] font-bold leading-[1.4]">{c.auth.welcomeTitle}</p>
            <p className="relative m-0 max-w-[240px] text-sm leading-[1.7] text-on-ink-muted">{c.auth.welcomeBody}</p>
          </div>
          <h1 className="m-0 mb-1 text-[17px] font-bold leading-[1.35] lg:text-2xl">{c.auth.whoTitle}</h1>
          <div role="radiogroup" aria-label={c.auth.whoTitle} className="flex flex-col gap-3">
            {roleCard("TECHNICIAN", c.auth.roleTech as [string, string], Wrench)}
            {roleCard("COMPANY", c.auth.roleCompany as [string, string], Building2)}
            {roleCard("OWNER", c.auth.roleOwner as [string, string], Building)}
          </div>
          <Link href="/join" className="focus-ring mt-1 self-center rounded-xs py-3 text-center text-[13px] font-semibold text-action-text">
            {c.auth.business}
          </Link>
          <div className="mt-auto pt-3 max-lg:sticky max-lg:bottom-0 max-lg:-mx-5 max-lg:bg-background max-lg:px-5 max-lg:pb-6">
            <button
              type="button"
              onClick={() => setStage("phone")}
              className="focus-ring press flex h-[54px] w-full items-center justify-center rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover"
            >
              {c.auth.continue}
            </button>
          </div>
          <p className="m-0 text-center text-sm text-muted-foreground">
            {c.auth.haveAccount}{" "}
            <Link href={redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : "/login"} className="focus-ring rounded-xs font-semibold text-action-text">
              {c.auth.signIn}
            </Link>
          </p>
        </div>
      </AuthShell>
    );
  }

  if (verifyEmail) {
    const next = () => router.push(nextAfterSignup("/items"));
    return (
      <AuthShell onBack={next}>
        <VerifyEmailCard onDone={next} onSkip={next} />
      </AuthShell>
    );
  }

  if (method === "phone") {
    return (
      <AuthShell step={otpStep} onBack={backToWho}>
        <PhoneOtpLogin declaredRole={role} onStepChange={(st) => setOtpStep(st === "phone" ? 1 : st === "code" ? 2 : 3)} onSuccess={finish} />
        <button type="button" onClick={() => setMethod("email")} className="focus-ring mt-4 min-h-11 self-center rounded-xs text-sm font-semibold text-action-text">
          {c.auth.emailRegister}
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell onBack={backToWho}>
      <div className="flex flex-col gap-2" data-v2>
        <h1 className="m-0 text-2xl font-bold leading-[1.35]">{t.auth.register.title}</h1>
        <p className="m-0 text-sm text-muted-foreground">{t.auth.register.subtitle}</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-5">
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
            className="text-start rtl:placeholder:text-end"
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
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder={t.auth.register.passwordPlaceholder}
              aria-invalid={!!errors.password}
              className="pe-12"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={
                showPassword
                  ? c.form.hidePassword
                  : c.form.showPassword
              }
              className="focus-ring absolute end-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors duration-200 hover:text-foreground"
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
              {t.auth.register.passwordTooShort}
            </p>
          )}
        </div>
        <Button
          type="submit"
          variant="electric"
          size="cta"
          className="w-full"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {t.auth.register.registering}
            </>
          ) : (
            t.auth.register.registerBtn
          )}
        </Button>
      </form>


      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t.auth.register.haveAccount}{" "}
        <Link
          href={redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : "/login"}
          className="focus-ring rounded-xs font-semibold text-action-text"
        >
          {t.auth.register.signIn}
        </Link>
      </p>
    </AuthShell>
  );
}
