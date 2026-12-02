"use client";

import * as React from "react";
import { toast } from "react-hot-toast";
import { Flag } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { apiClient, type MarketReportInput } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n";

const REASONS: Array<[MarketReportInput["reason"], string, string]> = [
  ["SPAM", "طلب وهمي أو إزعاج", "Fake request / spam"],
  ["MISLEADING", "بيانات مضللة", "Misleading details"],
  ["ABUSIVE", "إساءة", "Abusive"],
  ["FRAUD", "احتيال", "Fraud"],
  ["PROHIBITED", "قطعة ممنوعة", "Prohibited item"],
  ["OTHER", "سبب آخر", "Other"],
];

/** "Report" on a request sent to this trader (or its customer). Montra's team reviews it. */
export function ReportButton({ requestId }: { requestId: string }) {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState<MarketReportInput["reason"] | null>(null);
  const [aboutCustomer, setAboutCustomer] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await apiClient.reportMarket({ targetType: aboutCustomer ? "CUSTOMER" : "REQUEST", requestId, reason, note: note.trim() || undefined });
      toast.success(L("وصل بلاغك، سيراجعه فريق مونترا", "Report received; the Montra team will review it"));
      setOpen(false);
      setReason(null);
      setNote("");
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant="ghost" onClick={() => setOpen(true)}>
        <Flag className="size-4" />
        {L("إبلاغ", "Report")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{L("الإبلاغ عن هذا الطلب", "Report this request")}</DialogTitle>
            <DialogDescription>
              {L("يراجع فريق مونترا البلاغ. لا يعرف العميل من أبلغ عنه.", "The Montra team reviews reports. The customer is not told who reported.")}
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
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={aboutCustomer} onChange={(e) => setAboutCustomer(e.target.checked)} />
              {L("البلاغ عن العميل نفسه", "Report the customer")}
            </label>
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
              {L("إرسال البلاغ", "Send report")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
