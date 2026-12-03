"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { MessageCircle, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiClient, type CustomerWhatsAppStatus } from "@/lib/api/client";

const POLL_MS = 4_000;

/**
 * "Order updates on WhatsApp": the customer sends a short-lived code from
 * their own phone, which is what lets the WhatsApp assistant read their
 * orders. Hidden when the channel is off (or for accounts that are not customers).
 */
export function WhatsAppLinkCard() {
  const [status, setStatus] = useState<CustomerWhatsAppStatus | null>(null);
  const [code, setCode] = useState<{ code: string; waLink: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await apiClient.getCustomerWhatsApp();
      setStatus(s);
      if (s.linked) setCode(null);
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // While a code is on screen, watch for the link to land.
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [code, load]);

  if (!status || (!status.available && !status.linked)) return null;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      toast.error("حدثت مشكلة، جرّب مرة أخرى.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <CardTitle className="flex items-center gap-2">
          <MessageCircle className="size-4 text-muted-foreground" />
          متابعة الطلبات على واتساب
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          اربط رقمك لتتمكن من الاستفسار عن طلباتك على واتساب، وسيصلك تحديث عند تغيّر حالة الطلب.
        </p>
      </CardHeader>
      <CardContent className="space-y-4 pt-6">
        {status.linked ? (
          <>
            <p className="text-sm">
              مربوط بالرقم <span dir="ltr" className="font-medium tabular-nums">+{status.phone}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => run(async () => setStatus(await apiClient.setCustomerWhatsAppNotify(!status.notify)))}
              >
                {status.notify ? "إيقاف التحديثات" : "تشغيل التحديثات"}
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => run(async () => setStatus(await apiClient.unlinkCustomerWhatsApp()))}
              >
                فك الربط
              </Button>
            </div>
          </>
        ) : code ? (
          <div className="space-y-3">
            <p className="text-sm">أرسل هذا الكود من واتساب إلى رقم مونترا (صالح ربع ساعة):</p>
            <p dir="ltr" className="rounded-md bg-muted px-4 py-3 text-center font-mono text-lg font-semibold tracking-widest">
              {code.code}
            </p>
            <Button variant="electric" asChild className="w-full">
              <a href={code.waLink} target="_blank" rel="noopener noreferrer">
                افتح واتساب وأرسل الكود
              </a>
            </Button>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> بانتظار وصول الكود…
            </p>
          </div>
        ) : (
          <Button
            variant="electric"
            disabled={busy}
            onClick={() => run(async () => setCode(await apiClient.createCustomerWhatsAppLinkCode()))}
          >
            ربط واتساب
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
