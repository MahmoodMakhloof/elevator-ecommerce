"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, MessageSquareText, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient, type AccountDeletionPreview } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCartStore } from "@/lib/store/cart.store";
import { apiError, useMarket } from "@/components/market/shared";

/**
 * «حذف الحساب» on /profile (App Store 5.1.1(v) / Google Play): preview what
 * blocks it, re-confirm with a code to the sign-in phone (or the password of
 * an email-only account), then the account is anonymized server-side
 * (POST /auth/me/delete) and the session ends.
 */
export function DeleteAccountCard() {
  const { L } = useMarket();
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<AccountDeletionPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");

  const CONFIRM_WORD = L("حذف", "DELETE");

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const load = async () => {
    setOpen(true);
    setLoading(true);
    setError(null);
    try {
      setPreview(await apiClient.getAccountDeletionPreview());
    } catch (err) {
      setError(apiError(err, L("تعذّر التحقق من حالة الحساب. حاول مرة أخرى.", "Could not check the account. Try again.")));
    } finally {
      setLoading(false);
    }
  };

  const sendCode = async (channel?: "sms") => {
    setBusy(true);
    setError(null);
    try {
      const r = await apiClient.sendAccountDeletionCode(channel);
      setCodeSent(true);
      setResendIn(r.resendInSeconds);
      setSmsAvailable(!!r.smsAvailable);
      toast.success(r.channel === "sms" ? L("أرسلنا الرمز في رسالة SMS", "We sent the code by SMS") : L("أرسلنا الرمز على واتساب", "We sent the code on WhatsApp"));
    } catch (err) {
      setError(apiError(err, L("تعذّر إرسال الرمز.", "Could not send the code.")));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      await apiClient.deleteMyAccount(preview.confirmWith === "otp" ? { code } : { password });
      useCartStore.getState().clearCart();
      setUser(null);
      toast.success(L("حُذف حسابك. شكراً لاستخدامك مونترا.", "Your account was deleted. Thank you for using Montra."));
      router.push("/");
    } catch (err) {
      setError(apiError(err, L("تعذّر حذف الحساب.", "Could not delete the account.")));
      // A blocker may have appeared since the preview (a new order): refresh it.
      void apiClient.getAccountDeletionPreview().then(setPreview).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  const blockers = preview?.issues.filter((i) => i.severity === "BLOCK") ?? [];
  const warnings = preview?.issues.filter((i) => i.severity === "WARN") ?? [];
  const confirmed = confirmText.trim().toUpperCase() === CONFIRM_WORD.toUpperCase();
  const credentialOk = preview?.confirmWith === "otp" ? code.length === 6 : password.length > 0;

  return (
    <Card className="border-destructive/30">
      <CardHeader className="border-b border-border">
        <CardTitle className="flex items-center gap-2 text-destructive">
          <Trash2 className="size-4" />
          {L("حذف الحساب", "Delete account")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {L(
            "يحذف اسمك ورقمك وعناوينك وصور طلباتك ووثائق التوثيق، ويُنهي جلساتك على كل الأجهزة. لا يمكن التراجع عن ذلك. ",
            "Removes your name, number, addresses, request photos and verification documents, and signs you out everywhere. This cannot be undone. ",
          )}
          <Link href="/account/delete" className="text-action-text underline-offset-4 hover:underline">
            {L("ما الذي يُحذف وما الذي نحتفظ به؟", "What is deleted and what is kept?")}
          </Link>
        </p>
      </CardHeader>
      <CardContent className="space-y-4 pt-6">
        {error && (
          <p role="alert" className="rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}

        {!open ? (
          <Button type="button" variant="outline" className="text-destructive" onClick={() => void load()}>
            <Trash2 className="size-4" />
            {L("أريد حذف حسابي", "I want to delete my account")}
          </Button>
        ) : loading || !preview ? (
          loading ? <div aria-busy="true" className="space-y-2"><div className="h-4 w-48 animate-pulse rounded-xs bg-well motion-reduce:animate-none" /><div className="h-4 w-64 animate-pulse rounded-xs bg-well motion-reduce:animate-none" /></div> : null
        ) : (
          <div className="space-y-4">
            {blockers.length > 0 && (
              <div className="space-y-2 rounded-md bg-destructive-soft p-4 text-sm text-destructive">
                <p className="flex items-center gap-2 font-medium">
                  <AlertTriangle className="size-4" />
                  {L("لا يمكن حذف الحساب الآن:", "The account cannot be deleted yet:")}
                </p>
                <ul className="list-inside list-disc space-y-1">
                  {blockers.map((b) => (
                    <li key={b.code}>{b.message}</li>
                  ))}
                </ul>
              </div>
            )}
            {warnings.length > 0 && (
              <ul className="list-inside list-disc space-y-1 rounded-md bg-well p-4 text-sm text-text-muted">
                {warnings.map((w) => (
                  <li key={w.code}>{w.message}</li>
                ))}
              </ul>
            )}

            {preview.canDelete && (
              <>
                {preview.confirmWith === "otp" ? (
                  <div className="space-y-2">
                    <Label htmlFor="delete-code">
                      {L(`رمز التأكيد المرسل إلى ${preview.phone ?? ""}`, `Confirmation code sent to ${preview.phone ?? ""}`)}
                    </Label>
                    {!codeSent ? (
                      <Button type="button" variant="outline" disabled={busy} onClick={() => void sendCode()}>
                        {busy && <Loader2 className="animate-spin" />}
                        {L("أرسل رمز التأكيد", "Send confirmation code")}
                      </Button>
                    ) : (
                      <>
                        <Input
                          id="delete-code"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          dir="ltr"
                          className="h-12 max-w-48 text-center tabular-nums tracking-[0.4em]"
                          value={code}
                          onChange={(e) => setCode(e.target.value.replace(/[^\d٠-٩]/g, "").slice(0, 6))}
                        />
                        <div className="flex flex-wrap gap-3 text-[13px]">
                          <button
                            type="button"
                            className="focus-ring min-h-11 rounded font-medium text-action-text disabled:text-text-muted"
                            disabled={resendIn > 0 || busy}
                            onClick={() => void sendCode()}
                          >
                            {resendIn > 0 ? L(`إعادة الإرسال بعد ${resendIn} ث`, `Resend in ${resendIn}s`) : L("إعادة إرسال الرمز", "Resend code")}
                          </button>
                          {smsAvailable && resendIn <= 0 && (
                            <button type="button" className="focus-ring inline-flex min-h-11 items-center gap-1 rounded font-medium text-action-text" disabled={busy} onClick={() => void sendCode("sms")}>
                              <MessageSquareText className="size-4" />
                              {L("لم يصلك الرمز؟ أرسل برسالة SMS", "Didn't get it? Send by SMS")}
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="delete-password">{L("كلمة المرور", "Password")}</Label>
                    <Input
                      id="delete-password"
                      type="password"
                      autoComplete="current-password"
                      className="h-12 max-w-sm"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="delete-confirm">
                    {L(`للتأكيد اكتب «${CONFIRM_WORD}»`, `To confirm, type "${CONFIRM_WORD}"`)}
                  </Label>
                  <Input id="delete-confirm" className="h-12 max-w-48" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
                </div>

                <Button type="button" variant="destructive" disabled={busy || !confirmed || !credentialOk} onClick={() => void confirm()}>
                  {busy ? <Loader2 className="animate-spin" /> : <Trash2 className="size-4" />}
                  {L("احذف حسابي نهائيًا", "Delete my account permanently")}
                </Button>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
