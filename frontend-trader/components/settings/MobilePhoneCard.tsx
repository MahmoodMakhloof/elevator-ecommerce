"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Loader2, Smartphone } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";

/**
 * Lets an email-only trader add a WhatsApp-verified mobile number, so they can
 * sign in to the «مونترا للأعمال» app with a code instead of a password.
 */
export function MobilePhoneCard() {
  const { t, locale } = useI18n();
  const m = t.settings.mobilePhone;
  const user = useAuthStore((s) => s.user);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const [countries, setCountries] = useState<Array<{ code: string; nameAr: string; nameEn: string; dialCode: string }>>([]);
  const [countryCode, setCountryCode] = useState("EG");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"idle" | "phone" | "code">("idle");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiClient
      .getGeoCountries(true)
      .then(setCountries)
      .catch(() => undefined);
  }, []);

  const send = async () => {
    setBusy(true);
    try {
      await apiClient.requestPhoneOtp(phone, countryCode);
      toast.success(m.codeSent);
      setStep("code");
    } catch (err) {
      toast.error(getErrorMessage(err, t) || m.failed);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    try {
      await apiClient.linkLoginPhone(phone, countryCode, code);
      toast.success(m.linked);
      setStep("idle");
      setPhone("");
      setCode("");
      await checkAuth?.();
    } catch (err) {
      toast.error(getErrorMessage(err, t) || m.failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Smartphone className="size-4" />
          {m.title}
        </CardTitle>
        <CardDescription>{m.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm">
          {user?.loginPhone ? (
            <span dir="ltr">{interpolate(m.current, { phone: user.loginPhone })}</span>
          ) : (
            <span className="text-muted-foreground">{m.none}</span>
          )}
        </p>

        {step === "idle" && (
          <Button variant="outline" onClick={() => setStep("phone")}>
            {user?.loginPhone ? m.change : m.sendCode}
          </Button>
        )}

        {step === "phone" && (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy && phone.trim().length >= 6) void send();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="mp-country">{m.country}</Label>
              <select
                id="mp-country"
                className="h-10 rounded-md border bg-background px-2 text-sm"
                dir="ltr"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
              >
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {locale === "ar" ? c.nameAr : c.nameEn} +{c.dialCode}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-48 flex-1 space-y-1.5">
              <Label htmlFor="mp-phone">{m.phone}</Label>
              <Input id="mp-phone" type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <Button type="submit" disabled={busy || phone.trim().length < 6}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {m.sendCode}
            </Button>
          </form>
        )}

        {step === "code" && (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy && code.length === 6) void confirm();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="mp-code">{m.code}</Label>
              <Input
                id="mp-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                dir="ltr"
                className="w-40 text-center tracking-[0.4em]"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d٠-٩]/g, "").slice(0, 6))}
              />
            </div>
            <Button type="submit" disabled={busy || code.length !== 6}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {m.confirm}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
