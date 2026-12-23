"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { AuthShell, useLeaveAuth } from "@/components/auth/AuthShell";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { PhoneOtpLogin } from "@/components/market/PhoneOtpLogin";
import { useI18n } from "@/lib/i18n";
import { readAuthTarget, type AuthTarget } from "@/lib/safe-redirect";
import { toast } from "sonner";
import { promptLinkPhone } from "@/components/account/linkPhonePrompt";
import { AlertCircle, Check, Eye, EyeOff, Loader2 } from "lucide-react";

const schema = z.object({
  email: z.email(),
  password: z.string().min(6),
});

type LoginForm = z.infer<typeof schema>;

const REMEMBERED_EMAIL_KEY = "montra-remembered-email";

export default function LoginPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const c = useV2();
  const [otpStep, setOtpStep] = useState(1);

  // Back to the page the visitor came from; without one, home: each account type has its own.
  const [target, setTarget] = useState<AuthTarget>({ path: null, required: false, query: "" });
  const redirect = target.path ?? "/";
  const { login } = useAuthStore();
  const [method, setMethod] = useState<"phone" | "email">("phone");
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
    // Same-origin paths only: see safeRedirectPath for why a prefix regex is not enough.
    setTarget(readAuthTarget(window.location.search, window.location.origin));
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
      // Email-only accounts cannot open the phone-only app: offer to link a number.
      promptLinkPhone(useAuthStore.getState().user, locale === "ar");
      router.push(redirect);
    } catch (err: any) {
      setError(err?.response?.data?.message || t.auth.login.invalidCredentials);
    }
  };

  const trackCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(e.getModifierState?.("CapsLock") ?? false);
  };

  const leave = useLeaveAuth(target.required ? target.path : null);
  const METHODS = ["phone", "email"] as const;
  // The code opens the account, new or not: past it, no other ways in and no «أنشئ حسابًا».
  const signedIn = method === "phone" && otpStep === 3;
  const pick = (m: (typeof METHODS)[number]) => {
    setMethod(m);
    setOtpStep(1);
  };
  // Tabs (WAI-ARIA): arrows / Home / End move and select; only the selected tab is in the Tab order.
  const onTabKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const i = METHODS.indexOf(method);
    const rtl = document.documentElement.dir === "rtl";
    let next: number | null = null;
    if (e.key === "ArrowRight") next = rtl ? i - 1 : i + 1;
    else if (e.key === "ArrowLeft") next = rtl ? i + 1 : i - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = METHODS.length - 1;
    if (next === null) return;
    e.preventDefault();
    const m = METHODS[(next + METHODS.length) % METHODS.length];
    pick(m);
    document.getElementById(`login-tab-${m}`)?.focus();
  };

  const tabCls = (on: boolean) =>
    cn(
      "focus-ring min-h-11 rounded-md px-3 text-sm font-semibold transition-[background-color,color,box-shadow] duration-200",
      on ? "bg-card text-foreground shadow-1" : "text-muted-foreground hover:text-foreground",
    );

  return (
    <AuthShell onBack={leave}>
      {/* Sent here by a protected page (checkout): say why, in one line. */}
      {target.required ? (
        <p className="m-0 mb-4 rounded-md bg-action-soft px-4 py-3 text-sm font-medium text-action-text">
          {redirect.startsWith("/checkout") ? c.auth.loginForCheckout : c.auth.loginToContinue}
        </p>
      ) : null}
      {/* WhatsApp code first: most customers have a phone, not an email account. */}
      {signedIn ? null : (
        <div className="mb-6 grid grid-cols-2 gap-1 rounded-md bg-divider p-1" role="tablist" aria-label={c.auth.methods}>
          {METHODS.map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              id={`login-tab-${m}`}
              aria-controls={`login-panel-${m}`}
              aria-selected={method === m}
              tabIndex={method === m ? 0 : -1}
              onClick={() => pick(m)}
              onKeyDown={onTabKey}
              className={tabCls(method === m)}
            >
              {m === "phone" ? c.auth.tabPhone : c.auth.tabEmail}
            </button>
          ))}
        </div>
      )}

      <div
        {...(signedIn ? {} : { role: "tabpanel", id: `login-panel-${method}`, "aria-labelledby": `login-tab-${method}` })}
        className={cn("flex flex-1 flex-col", signedIn && "pt-4")}
      >

      {method === "phone" ? (
        <PhoneOtpLogin
          onStepChange={(s) => setOtpStep(s === "phone" ? 1 : s === "code" ? 2 : 3)}
          onSuccess={() => {
            toast.success(t.auth.login.loginSuccess);
            router.push(redirect);
          }}
        />
      ) : (
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" data-v2>
        <div className="flex flex-col gap-2">
          <h1 className="m-0 text-2xl font-bold leading-[1.35]">{t.auth.login.title}</h1>
          <p className="m-0 text-sm text-muted-foreground">{t.auth.login.subtitle}</p>
        </div>
        {error && (
          <div role="alert" className="v2-fade flex items-start gap-3 rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
            <AlertCircle aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <Label htmlFor="email" className="text-[13px] font-semibold">{t.auth.login.email}</Label>
          <div className="relative">
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              dir="ltr"
              placeholder={t.auth.login.emailPlaceholder}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "email-error" : undefined}
              className="pe-10 text-start"
              {...register("email")}
            />
            {emailLooksValid && (
              <Check aria-hidden className="absolute end-3 top-1/2 size-5 -translate-y-1/2 text-success" strokeWidth={1.75} />
            )}
          </div>
          {errors.email && (
            <p id="email-error" className="m-0 text-[13px] font-medium text-destructive">
              {t.auth.login.invalidEmail}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-[13px] font-semibold">{t.auth.login.password}</Label>
            <Link href="/forgot-password" className="focus-ring -my-3 flex min-h-11 items-center rounded-xs px-1 text-[13px] font-semibold text-action-text">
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
              aria-describedby={errors.password ? "password-error" : undefined}
              dir="ltr"
              className="pe-12 text-start rtl:placeholder:text-end"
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
              aria-label={showPassword ? c.form.hidePassword : c.form.showPassword}
              className="focus-ring absolute end-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff aria-hidden className="size-5" strokeWidth={1.75} /> : <Eye aria-hidden className="size-5" strokeWidth={1.75} />}
            </button>
          </div>
          {capsLock && (
            <p className="m-0 flex items-center gap-2 text-[13px] font-medium text-warning">
              <AlertCircle aria-hidden className="size-4" strokeWidth={1.75} />
              {c.form.capsLock}
            </p>
          )}
          {errors.password && (
            <p id="password-error" className="m-0 text-[13px] font-medium text-destructive">
              {t.auth.login.passwordRequired}
            </p>
          )}
        </div>

        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-sm text-muted-foreground">
          <Checkbox checked={rememberEmail} onCheckedChange={(v) => setRememberEmail(v === true)} />
          {c.form.rememberEmail}
        </label>

        <button
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-50"
        >
          {isSubmitting && <Loader2 aria-hidden className="size-5 animate-spin" />}
          {isSubmitting ? t.auth.login.loggingIn : t.auth.login.loginBtn}
        </button>
      </form>
      )}
      </div>

      {signedIn ? null : (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {c.auth.noAccount}{" "}
          <Link
            href={`/register${target.query}`}
            className="focus-ring rounded-xs font-semibold text-action-text"
          >
            {c.auth.signUp}
          </Link>
        </p>
      )}
    </AuthShell>
  );
}
