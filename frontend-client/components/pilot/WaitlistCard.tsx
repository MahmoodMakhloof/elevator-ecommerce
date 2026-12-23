"use client";

import { useState } from "react";
import { MapPinOff, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import type { PilotSection } from "@/lib/pilot";

/**
 * Shown instead of an error when a request comes from outside the pilot area
 * (PILOT_OUT_OF_AREA): a polite «we are not there yet» and a phone field for
 * the waitlist. The admin sees it under «المرحلة التجريبية» (docs/PILOT.md).
 */
export function WaitlistCard({
  countryCode,
  regionId,
  city,
  section,
  phone: initialPhone,
  message,
}: {
  countryCode: string;
  regionId?: string | null;
  city?: string | null;
  section: PilotSection;
  phone?: string | null;
  message?: string;
}) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");

  const send = async () => {
    if (state === "sending") return;
    setState("sending");
    try {
      await apiClient.joinPilotWaitlist({
        countryCode,
        ...(regionId ? { regionId } : {}),
        ...(city ? { city } : {}),
        phone: phone.trim(),
        section,
      });
      setState("done");
    } catch {
      setState("error");
    }
  };

  return (
    <div role="status" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4" data-testid="pilot-waitlist">
      <div className="flex items-start gap-3">
        <MapPinOff aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <div className="flex flex-col gap-1">
          <p className="m-0 text-[15px] font-semibold">{L("لم نصل إلى منطقتك بعد", "We are not in your area yet")}</p>
          <p className="m-0 text-[14px] leading-[1.7] text-muted-foreground">
            {message ?? L("نبدأ في مناطق محددة أولًا. اترك رقمك وسنخبرك عندما نبدأ في منطقتك.", "We are starting in a few areas first. Leave your number and we will tell you as soon as we start there.")}
          </p>
        </div>
      </div>
      {state === "done" ? (
        <p className="m-0 flex items-center gap-2 text-[14px] font-semibold text-success">
          <CheckCircle2 aria-hidden className="size-4" />
          {L("تم. سنتواصل معك.", "Done. We will be in touch.")}
        </p>
      ) : (
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <Input
            type="tel"
            dir="ltr"
            inputMode="tel"
            autoComplete="tel"
            required
            minLength={6}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={L("رقم الواتساب", "WhatsApp number")}
            aria-label={L("رقم الواتساب", "WhatsApp number")}
            className="h-11"
          />
          <Button type="submit" className="h-11 shrink-0" disabled={state === "sending" || phone.trim().length < 6}>
            {L("أخبرني", "Notify me")}
          </Button>
        </form>
      )}
      {state === "error" ? <p className="m-0 text-[13px] text-destructive">{L("تعذّر الحفظ. تأكد من الرقم وحاول مرة أخرى.", "Could not save. Check the number and try again.")}</p> : null}
    </div>
  );
}
