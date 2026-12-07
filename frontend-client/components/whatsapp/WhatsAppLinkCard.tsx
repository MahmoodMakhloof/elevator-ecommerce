"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Loader2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/v2/Sheet";
import { AccountRow } from "@/components/account/AccountRow";
import { apiClient, type CustomerWhatsAppStatus } from "@/lib/api/client";
import { useAccountCopy } from "@/lib/i18n/account";

const POLL_MS = 4_000;

/**
 * "Order updates on WhatsApp" as a profile row: the status sits on the row,
 * the linking flow opens in a sheet. The customer sends a short-lived code
 * from their own phone, which is what lets the WhatsApp assistant read their
 * orders. Hidden when the channel is off (or for accounts that are not customers).
 */
export function WhatsAppLinkRow() {
  const c = useAccountCopy();
  const [status, setStatus] = useState<CustomerWhatsAppStatus | null>(null);
  const [code, setCode] = useState<{ code: string; waLink: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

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
      toast.error(c.failed);
    } finally {
      setBusy(false);
    }
  };

  const phone = status.phone ? `+${status.phone}` : "";

  return (
    <>
      <AccountRow
        icon={MessageCircle}
        tone={status.linked ? "success" : "neutral"}
        title={c.whatsapp}
        subtitle={
          status.linked ? (
            <>
              {c.whatsappLinked("")}
              <span dir="ltr" className="tabular-nums">{phone}</span>
            </>
          ) : (
            c.whatsappNotLinked
          )
        }
        onClick={() => setOpen(true)}
        data-testid="profile-whatsapp-row"
      />
      <Sheet open={open} onOpenChange={setOpen} title={c.whatsapp} description={c.whatsappIntro} closeLabel={c.close}>
        {status.linked ? (
          <div className="space-y-4">
            <p className="text-[15px]">
              {c.whatsappLinked("")}
              <span dir="ltr" className="font-medium tabular-nums">{phone}</span>
            </p>
            <p className="text-[13px] text-text-muted">{status.notify ? c.whatsappNotifyOn : c.whatsappNotifyOff}</p>
            <div className="flex flex-col gap-2">
              <Button
                variant="outline"
                size="lg"
                disabled={busy}
                onClick={() => run(async () => setStatus(await apiClient.setCustomerWhatsAppNotify(!status.notify)))}
              >
                {status.notify ? c.whatsappStop : c.whatsappStart}
              </Button>
              <Button
                variant="ghost"
                size="lg"
                className="text-destructive hover:text-destructive"
                disabled={busy}
                onClick={() => run(async () => setStatus(await apiClient.unlinkCustomerWhatsApp()))}
              >
                {c.whatsappUnlink}
              </Button>
            </div>
          </div>
        ) : code ? (
          <div className="space-y-4">
            <p className="text-[15px]">{c.whatsappSendCode}</p>
            <p dir="ltr" className="rounded-md bg-well px-4 py-3 text-center font-mono text-xl font-bold tabular-nums tracking-widest">
              {code.code}
            </p>
            <Button variant="electric" size="lg" asChild className="w-full">
              <a href={code.waLink} target="_blank" rel="noopener noreferrer">
                {c.whatsappOpen}
              </a>
            </Button>
            <p className="flex items-center gap-2 text-[13px] text-text-muted" role="status">
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> {c.whatsappWaiting}
            </p>
          </div>
        ) : (
          <Button
            variant="electric"
            size="lg"
            className="w-full"
            disabled={busy}
            onClick={() => run(async () => setCode(await apiClient.createCustomerWhatsAppLinkCode()))}
          >
            {busy && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
            {c.whatsappLink}
          </Button>
        )}
      </Sheet>
    </>
  );
}
