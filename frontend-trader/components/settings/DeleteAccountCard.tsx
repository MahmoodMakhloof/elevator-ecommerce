"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";

type Preview = Awaited<ReturnType<typeof apiClient.getAccountDeletionPreview>>;

const STOREFRONT_URL = (process.env.NEXT_PUBLIC_STOREFRONT_URL || "https://montralift.com").replace(/\/+$/, "");

/**
 * Settings → Security: self-service deletion of a trader / cabin-factory
 * account. The server deactivates the trader profile (no more market
 * dispatch, offers withdrawn), anonymizes the login and keeps the financial
 * records. Blockers (assigned orders, commission due…) come from the preview.
 */
export function DeleteAccountCard() {
  const { t } = useI18n();
  const m = t.settings.deleteAccount;
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const load = async () => {
    setLoading(true);
    try {
      setPreview(await apiClient.getAccountDeletionPreview());
    } catch (err) {
      toast.error(getErrorMessage(err, t, m.loadError));
    } finally {
      setLoading(false);
    }
  };

  const sendCode = async (channel?: "sms") => {
    setBusy(true);
    try {
      const r = await apiClient.sendAccountDeletionCode(channel);
      setCodeSent(true);
      setResendIn(r.resendInSeconds);
      setSmsAvailable(!!r.smsAvailable);
      toast.success(r.channel === "sms" ? m.codeSentSms : m.codeSentWhatsapp);
    } catch (err) {
      toast.error(getErrorMessage(err, t, m.sendFailed));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!preview) return;
    setBusy(true);
    try {
      await apiClient.deleteMyAccount(preview.confirmWith === "otp" ? { code } : { password });
      // The server already ended the session; only the local state is left.
      useAuthStore.setState({ user: null, isAuthenticated: false });
      toast.success(m.deleted);
      router.replace("/login");
    } catch (err) {
      toast.error(getErrorMessage(err, t, m.failed));
      void apiClient.getAccountDeletionPreview().then(setPreview).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  const blockers = preview?.issues.filter((i) => i.severity === "BLOCK") ?? [];
  const warnings = preview?.issues.filter((i) => i.severity === "WARN") ?? [];
  const confirmed = confirmText.trim().toUpperCase() === m.confirmWord.toUpperCase();
  const credentialOk = preview?.confirmWith === "otp" ? code.length === 6 : password.length > 0;

  return (
    <Card className="border-destructive/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-destructive">
          <Trash2 className="size-4" />
          {m.title}
        </CardTitle>
        <CardDescription>
          {m.description}{" "}
          <a href={`${STOREFRONT_URL}/account/delete`} target="_blank" rel="noreferrer" className="text-primary hover:underline">
            {m.learnMore}
          </a>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!preview ? (
          <Button variant="outline" className="text-destructive" disabled={loading} onClick={() => void load()}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            {m.start}
          </Button>
        ) : (
          <>
            {blockers.length > 0 && (
              <div className="space-y-2 rounded-md border border-destructive/30 p-3 text-sm text-destructive">
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="size-4" />
                  {m.blockedTitle}
                </p>
                <ul className="list-inside list-disc space-y-1">
                  {blockers.map((b) => (
                    <li key={b.code}>{b.message}</li>
                  ))}
                </ul>
              </div>
            )}
            {warnings.length > 0 && (
              <ul className="list-inside list-disc space-y-1 rounded-md border p-3 text-sm text-muted-foreground">
                {warnings.map((w) => (
                  <li key={w.code}>{w.message}</li>
                ))}
              </ul>
            )}

            {preview.canDelete && (
              <div className="space-y-4">
                {preview.confirmWith === "otp" ? (
                  <div className="space-y-2">
                    <Label htmlFor="del-code">{interpolate(m.codeLabel, { phone: preview.phone ?? "" })}</Label>
                    {!codeSent ? (
                      <Button variant="outline" disabled={busy} onClick={() => void sendCode()}>
                        {busy && <Loader2 className="size-4 animate-spin" />}
                        {m.sendCode}
                      </Button>
                    ) : (
                      <>
                        <Input
                          id="del-code"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          dir="ltr"
                          maxLength={6}
                          className="max-w-48 text-center tracking-[0.4em]"
                          value={code}
                          onChange={(e) => setCode(e.target.value.replace(/[^\d٠-٩]/g, "").slice(0, 6))}
                        />
                        <div className="flex flex-wrap gap-3 text-xs">
                          <button
                            type="button"
                            className="font-medium text-primary disabled:text-muted-foreground"
                            disabled={resendIn > 0 || busy}
                            onClick={() => void sendCode()}
                          >
                            {resendIn > 0 ? interpolate(m.resendIn, { seconds: resendIn }) : m.resend}
                          </button>
                          {smsAvailable && resendIn <= 0 && (
                            <button type="button" className="font-medium text-primary" disabled={busy} onClick={() => void sendCode("sms")}>
                              {m.sms}
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="del-password">{m.passwordLabel}</Label>
                    <Input
                      id="del-password"
                      type="password"
                      autoComplete="current-password"
                      className="max-w-sm"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="del-confirm">{interpolate(m.confirmLabel, { word: m.confirmWord })}</Label>
                  <Input id="del-confirm" className="max-w-48" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
                </div>
                <Button variant="destructive" disabled={busy || !confirmed || !credentialOk} onClick={() => void submit()}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  {m.submit}
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
