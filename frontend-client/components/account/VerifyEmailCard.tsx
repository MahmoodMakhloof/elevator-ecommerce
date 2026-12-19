"use client";

/**
 * «أدخل رمز التحقق المرسل لبريدك» (security audit 2026-12-07): an account
 * registered with an email proves the address with the 6-digit code the API
 * emailed at sign-up (POST /auth/email/verify; a new code: POST
 * /auth/email/resend). Browsing and orders never wait for it; only linking a
 * sign-in phone does. Renders nothing once the address is verified (or for
 * phone-only accounts). `onDone` lets the sign-up flow continue after it.
 */
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, MailCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { apiError } from "@/components/market/shared";

export function VerifyEmailCard({ onDone, onSkip }: { onDone?: () => void; onSkip?: () => void }) {
  const { locale } = useI18n();
  const isAr = locale === "ar";
  const user = useAuthStore((s) => s.user);
  const fetchUser = useAuthStore((s) => s.fetchUser);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(60);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  const hidden = !user?.email || !!user.emailVerifiedAt;
  // In the sign-up flow, nothing to verify means: carry on.
  const done = useRef(false);
  useEffect(() => {
    if (hidden && onDone && !done.current) {
      done.current = true;
      onDone();
    }
  }, [hidden, onDone]);

  if (hidden) return null;

  const verify = async () => {
    if (code.length !== 6 || busy) return;
    setError(null);
    setBusy(true);
    try {
      await apiClient.verifyEmail(code);
      await fetchUser();
      toast.success(isAr ? "تم التحقق من بريدك الإلكتروني." : "Your email is verified.");
      // The refreshed user is verified now: the effect above calls onDone.
    } catch (err) {
      setError(apiError(err, isAr ? "الرمز غير صحيح أو انتهت صلاحيته." : "The code is wrong or expired."));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (resendIn > 0 || busy) return;
    setError(null);
    setBusy(true);
    try {
      const r = await apiClient.resendEmailCode();
      setResendIn(r.resendInSeconds ?? 60);
      toast.success(isAr ? "أرسلنا رمزًا جديدًا إلى بريدك." : "We sent a new code to your email.");
    } catch (err) {
      setError(apiError(err, isAr ? "تعذّر إرسال الرمز. حاول مرة أخرى." : "Could not send the code. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card id="verify-email" className="scroll-mt-24">
      <CardHeader className="border-b border-border">
        <CardTitle className="flex items-center gap-2">
          <MailCheck className="size-4 text-muted-foreground" />
          {isAr ? "تحقّق من بريدك الإلكتروني" : "Verify your email"}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {isAr ? "أدخل رمز التحقق المرسل إلى بريدك:" : "Enter the verification code sent to:"}
          {/* On its own line, so a long address wraps whole instead of splitting mid-word. */}
          <span className="my-1 block font-medium text-foreground [overflow-wrap:anywhere]">
            <bdi dir="ltr">{user?.email}</bdi>
          </span>
          {isAr ? "يلزم التحقق قبل ربط رقم هاتف بحسابك." : "It is needed before you link a phone number."}
        </p>
      </CardHeader>
      <CardContent className="pt-6">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void verify();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="verify-email-code">{isAr ? "أدخل رمز التحقق المرسل لبريدك" : "Enter the code sent to your email"}</Label>
            <Input
              id="verify-email-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
              aria-invalid={!!error}
              className="text-center font-semibold tabular-nums tracking-widest"
            />
            <button
              type="button"
              disabled={resendIn > 0 || busy}
              className="min-h-11 text-sm text-muted-foreground hover:underline disabled:no-underline disabled:opacity-60"
              onClick={() => void resend()}
            >
              {resendIn > 0
                ? isAr ? `إعادة الإرسال بعد ${resendIn} ث` : `Resend in ${resendIn}s`
                : isAr ? "أعد إرسال الرمز" : "Resend the code"}
            </button>
          </div>
          {error && (
            <p role="alert" className="rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="electric" disabled={busy || code.length !== 6}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {isAr ? "تحقّق" : "Verify"}
            </Button>
            {onSkip && (
              <Button type="button" variant="ghost" onClick={onSkip}>
                {isAr ? "لاحقًا" : "Later"}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
