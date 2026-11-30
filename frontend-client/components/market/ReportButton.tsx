"use client";

import { useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { apiClient, type MarketReportInput } from "@/lib/api/client";
import { apiError, useMarket } from "./shared";

const REASONS: Array<[MarketReportInput["reason"], string, string]> = [
  ["MISLEADING", "سعر أو بيانات مضللة", "Misleading price or details"],
  ["NO_RESPONSE", "لا يرد أو لم يلتزم", "No response / did not deliver"],
  ["FRAUD", "احتيال", "Fraud"],
  ["ABUSIVE", "إساءة", "Abusive"],
  ["SPAM", "إزعاج أو محتوى غير متعلق", "Spam / unrelated"],
  ["OTHER", "سبب آخر", "Other"],
];

/** "Report" on an offer: Montra's team reviews it (the trader is not told who reported). */
export function ReportButton({ offerId, traderName }: { offerId: string; traderName?: string }) {
  const { L } = useMarket();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<MarketReportInput["reason"] | null>(null);
  const [aboutTrader, setAboutTrader] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await apiClient.reportMarket({ targetType: aboutTrader ? "TRADER" : "OFFER", offerId, reason, note: note.trim() || undefined });
      toast.success(L("وصل بلاغك، سيراجعه فريق مونترا", "Report received; the Montra team will review it"));
      setOpen(false);
      setReason(null);
      setNote("");
    } catch (err) {
      toast.error(apiError(err, L("تعذّر إرسال البلاغ", "Could not send the report")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setOpen(true)}>
        <Flag className="size-4" />
        {L("إبلاغ", "Report")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{L("الإبلاغ عن هذا العرض", "Report this offer")}</DialogTitle>
            <DialogDescription>
              {L("يراجع فريق مونترا البلاغ. لا يعرف التاجر من أبلغ عنه.", "The Montra team reviews reports. The trader is not told who reported.")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {REASONS.map(([value, ar, en]) => (
                <Button key={value} type="button" size="sm" variant={reason === value ? "default" : "outline"} onClick={() => setReason(value)}>
                  {L(ar, en)}
                </Button>
              ))}
            </div>
            {traderName && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4" checked={aboutTrader} onChange={(e) => setAboutTrader(e.target.checked)} />
                {L(`البلاغ عن التاجر ${traderName} نفسه`, `Report the trader ${traderName} itself`)}
              </label>
            )}
            <Textarea
              value={note}
              maxLength={1000}
              onChange={(e) => setNote(e.target.value)}
              placeholder={L("تفاصيل تساعدنا (اختياري)", "Details that help us (optional)")}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {L("إلغاء", "Cancel")}
            </Button>
            <Button type="button" disabled={!reason || busy} onClick={() => void send()}>
              {busy && <Loader2 className="animate-spin" />}
              {L("إرسال البلاغ", "Send report")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
