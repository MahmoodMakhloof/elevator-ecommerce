"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Copy, Download, KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "react-hot-toast";

import { TotpEnrollment, TotpStatus, apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { useAuthStore } from "@/lib/store/auth.store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DateText, ErrorState, InfoList, InfoRow, LoadingState, PageHeader, Section, useConfirm } from "@/components/admin";

const copy = async (text: string, okMessage: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(okMessage);
  } catch {
    toast.error("تعذّر النسخ. حدّد النص وانسخه يدويًا.");
  }
};

/** Recovery codes: shown once, right after confirming. Leaving this screen discards them. */
function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const download = () => {
    const blob = new Blob([`Montra Admin — recovery codes\n\n${codes.join("\n")}\n`], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "montra-admin-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Section
      title="رموز الاسترداد"
      description="احفظها الآن في مكان آمن. لن تظهر مرة أخرى، ويُستخدم كل رمز مرة واحدة فقط إذا فقدت هاتفك."
      icon={<KeyRound />}
    >
      <div className="mb-4 flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft p-3 text-sm text-warning-text">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>بدون هذه الرموز أو تطبيق المصادقة لن تستطيع الدخول، وسيحتاج حسابك إلى إعادة ضبط من المدير العام أو من خادم النظام.</p>
      </div>
      <ul dir="ltr" className="grid grid-cols-2 gap-2 rounded-md border border-border bg-surface p-4 font-mono text-sm sm:grid-cols-5">
        {codes.map((c) => (
          <li key={c} className="select-all text-center tracking-wider">{c}</li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void copy(codes.join("\n"), "تم نسخ الرموز")}>
          <Copy aria-hidden="true" />نسخ
        </Button>
        <Button type="button" variant="outline" onClick={download}>
          <Download aria-hidden="true" />تنزيل ملف
        </Button>
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-primary" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        حفظت رموز الاسترداد في مكان آمن
      </label>
      <Button type="button" variant="electric" className="mt-4" disabled={!saved} onClick={onDone}>
        تم
      </Button>
    </Section>
  );
}

function EnrollFlow({ onEnabled }: { onEnabled: (codes: string[]) => void }) {
  const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null);
  const [starting, setStarting] = useState(false);
  const [code, setCode] = useState("");
  const [confirming, setConfirming] = useState(false);

  const start = async () => {
    setStarting(true);
    try {
      setEnrollment(await apiClient.startTotpEnrollment());
    } catch (error) {
      toast.error(apiErrorText(error));
    } finally {
      setStarting(false);
    }
  };

  const confirmCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return toast.error("رمز التحقق مطلوب");
    setConfirming(true);
    try {
      const { recoveryCodes } = await apiClient.confirmTotpEnrollment(code.trim());
      onEnabled(recoveryCodes);
    } catch (error) {
      toast.error(apiErrorText(error));
      setCode("");
    } finally {
      setConfirming(false);
    }
  };

  if (!enrollment) {
    return (
      <Section title="تفعيل التحقق بخطوتين" description="أضف طبقة حماية ثانية: رمز متغيّر من تطبيق المصادقة على هاتفك." icon={<ShieldCheck />}>
        <Button type="button" variant="electric" onClick={() => void start()} disabled={starting}>
          {starting ? "جارٍ التجهيز…" : "ابدأ الإعداد"}
        </Button>
      </Section>
    );
  }

  return (
    <Section title="إعداد تطبيق المصادقة" description="استخدم Google Authenticator أو Microsoft Authenticator أو Authy أو أي تطبيق TOTP." icon={<ShieldCheck />}>
      <ol className="space-y-6 text-sm">
        <li>
          <p className="mb-3 font-medium">١. امسح رمز QR من التطبيق</p>
          {/* The QR must sit on white to be scannable in both themes: the design system's always-light surface. */}
          <div className="inline-block rounded-md border border-border bg-qr-surface p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={enrollment.qrDataUrl} alt="رمز QR لإعداد تطبيق المصادقة" width={200} height={200} />
          </div>
        </li>
        <li>
          <p className="mb-2 font-medium">أو أدخل المفتاح يدويًا</p>
          <div className="flex flex-wrap items-center gap-2">
            <code dir="ltr" className="select-all rounded-md border border-border bg-surface px-3 py-2 font-mono text-sm tracking-wider">
              {enrollment.secret.match(/.{1,4}/g)?.join(" ")}
            </code>
            <Button type="button" variant="outline" size="sm" onClick={() => void copy(enrollment.secret, "تم نسخ المفتاح")}>
              <Copy aria-hidden="true" />نسخ
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">النوع: مبني على الوقت (Time-based) — 6 أرقام — 30 ثانية.</p>
        </li>
        <li>
          <form onSubmit={confirmCode} className="max-w-xs space-y-2">
            <Label htmlFor="totp-confirm" className="font-medium">٢. أدخل الرمز الظاهر في التطبيق للتأكيد</Label>
            <Input
              id="totp-confirm"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              placeholder="123456"
              className="text-center tracking-widest"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Button type="submit" variant="electric" disabled={confirming}>
              {confirming ? "جارٍ التحقق…" : "تأكيد وتفعيل"}
            </Button>
          </form>
        </li>
      </ol>
    </Section>
  );
}

function DisableFlow({ onDisabled }: { onDisabled: () => void }) {
  const [password, setPassword] = useState("");
  const [value, setValue] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const { confirm, confirmDialog } = useConfirm();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return toast.error("كلمة المرور مطلوبة");
    if (!value.trim()) return toast.error(useRecovery ? "رمز الاسترداد مطلوب" : "رمز التحقق مطلوب");
    const { confirmed } = await confirm({
      title: "إيقاف التحقق بخطوتين؟",
      description: "سيعود حسابك إلى كلمة المرور وحدها، وستنتهي جلساتك الأخرى.",
      confirmLabel: "إيقاف",
      tone: "destructive",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.disableTotp({ password, ...(useRecovery ? { recoveryCode: value.trim() } : { code: value.trim() }) });
      toast.success("تم إيقاف التحقق بخطوتين");
      onDisabled();
    } catch (error) {
      toast.error(apiErrorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="إيقاف التحقق بخطوتين" description="يتطلب كلمة المرور الحالية ورمزًا صالحًا." icon={<ShieldOff />}>
      <form onSubmit={submit} className="max-w-sm space-y-4">
        <div className="space-y-2">
          <Label htmlFor="disable-password">كلمة المرور الحالية</Label>
          <Input id="disable-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="disable-code">{useRecovery ? "رمز الاسترداد" : "رمز التحقق"}</Label>
          <Input
            id="disable-code"
            dir="ltr"
            inputMode={useRecovery ? "text" : "numeric"}
            autoComplete="one-time-code"
            maxLength={useRecovery ? 16 : 7}
            placeholder={useRecovery ? "XXXXX-XXXXX" : "123456"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button type="button" variant="link" className="h-auto p-0 text-xs" onClick={() => { setUseRecovery((v) => !v); setValue(""); }}>
            {useRecovery ? "استخدام رمز التطبيق" : "استخدام رمز استرداد"}
          </Button>
        </div>
        <Button type="submit" variant="destructive" disabled={busy}>
          {busy ? "جارٍ الإيقاف…" : "إيقاف التحقق بخطوتين"}
        </Button>
      </form>
      {confirmDialog}
    </Section>
  );
}

export default function SecurityPage() {
  const params = useSearchParams();
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const { data, error, loading, reload } = useAsync<TotpStatus>(() => apiClient.getTotpStatus(), []);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  // /auth/me carries `totpEnabledAt`; keep the store in step after enabling/disabling.
  const refresh = async () => {
    await reload();
    await checkAuth();
  };

  useEffect(() => {
    if (params?.get("required") && data && !data.enabled) {
      toast("التحقق بخطوتين مطلوب لحسابات المسؤولين. أكمل الإعداد للمتابعة.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.enabled]);

  return (
    <div>
      <PageHeader title="الأمان والتحقق بخطوتين" description="حماية حسابك بتطبيق مصادقة يولّد رمزًا متغيّرًا عند كل تسجيل دخول." />

      {loading && !data ? (
        <LoadingState variant="detail" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <div className="flex max-w-3xl flex-col gap-6">
          {data.required && !data.enabled ? (
            <div role="alert" className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft p-4 text-sm text-warning-text">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>التحقق بخطوتين مطلوب الآن لجميع المسؤولين. أكمل الإعداد أدناه لتتمكن من استخدام باقي اللوحة.</p>
            </div>
          ) : null}

          {recoveryCodes ? (
            <RecoveryCodes codes={recoveryCodes} onDone={() => { setRecoveryCodes(null); void refresh(); }} />
          ) : data.enabled ? (
            <>
              <Section title="الحالة" icon={<ShieldCheck />}>
                <InfoList>
                  <InfoRow label="التحقق بخطوتين" value={<span className="font-medium text-success">مفعّل</span>} />
                  <InfoRow label="تاريخ التفعيل" value={<DateText value={data.enabledAt} withTime />} />
                  <InfoRow label="رموز الاسترداد المتبقية" value={<span className="numeric">{formatNumber(data.recoveryCodesRemaining)}</span>} />
                </InfoList>
                {data.recoveryCodesRemaining <= 2 ? (
                  <p className="mt-3 text-sm text-warning-text">رموز الاسترداد على وشك النفاد. أوقف التحقق بخطوتين ثم أعد تفعيله لإصدار رموز جديدة.</p>
                ) : null}
              </Section>
              <DisableFlow onDisabled={() => void refresh()} />
            </>
          ) : !data.keyConfigured ? (
            <Section title="التحقق بخطوتين غير متاح" icon={<ShieldOff />}>
              <p className="text-sm text-muted-foreground">
                لم يُضبط مفتاح التشفير على الخادم بعد، لذلك لا يمكن تفعيل التحقق بخطوتين. اطلب من فريق التشغيل ضبط
                {" "}<bdi dir="ltr" className="font-mono">TOTP_ENCRYPTION_KEY</bdi>.
              </p>
            </Section>
          ) : (
            <EnrollFlow onEnabled={(codes) => setRecoveryCodes(codes)} />
          )}
        </div>
      ) : null}
    </div>
  );
}
