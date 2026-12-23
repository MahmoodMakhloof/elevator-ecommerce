"use client";

import { useState } from "react";
import { CheckCircle2, FileText, Loader2, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { cn, formatCurrency } from "@/lib/utils";
import { formatCairoDate } from "@/lib/services/labels";
import type { ServiceQuote } from "@/lib/services/types";
import { arMonths } from "@/lib/i18n/plural";

interface Props {
  quote: ServiceQuote;
  /** QUOTED: interactive accept/decline actions. ACCEPTED and later: read-only recap. */
  interactive?: boolean;
  onAccept?: () => Promise<void>;
  onDecline?: (reason?: string) => Promise<void>;
}

export function QuoteCard({ quote, interactive, onAccept, onDecline }: Props) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const [accepting, setAccepting] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const isExpired = new Date(quote.validUntil).getTime() < Date.now();

  const extractMessage = (err: unknown) =>
    (err as { response?: { data?: { message?: string } } })?.response?.data?.message;

  const handleAccept = async () => {
    if (!onAccept) return;
    setError(null);
    setAccepting(true);
    try {
      await onAccept();
    } catch (err: unknown) {
      setError(extractMessage(err) || (ar ? "تعذّرت الموافقة على العرض." : "Could not accept the quote."));
    } finally {
      setAccepting(false);
    }
  };

  const handleDecline = async () => {
    if (!onDecline) return;
    setError(null);
    setDeclining(true);
    try {
      await onDecline(declineReason.trim() || undefined);
      setDeclineOpen(false);
      setDeclineReason("");
    } catch (err: unknown) {
      setError(extractMessage(err) || (ar ? "تعذّر رفض العرض." : "Could not decline the quote."));
    } finally {
      setDeclining(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div className="flex items-start gap-2">
          <FileText className="mt-0.5 size-5 shrink-0 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">{ar ? "عرض السعر" : "Quote"}</h2>
        </div>

        {/* Lines table */}
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-sm">
            <thead className="bg-surface text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-start font-medium">{ar ? "البند" : "Item"}</th>
                <th className="px-3 py-2.5 text-end font-medium">{ar ? "الكمية" : "Qty"}</th>
                <th className="px-3 py-2.5 text-end font-medium">{ar ? "سعر الوحدة" : "Unit price"}</th>
                <th className="px-4 py-2.5 text-end font-medium">{ar ? "الإجمالي" : "Total"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {quote.lines.map((line, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-3 text-foreground">{line.description}</td>
                  <td className="px-3 py-3 text-end tabular-nums text-muted-foreground">{line.quantity}</td>
                  <td className="px-3 py-3 text-end tabular-nums text-muted-foreground">
                    {formatCurrency(line.unitPrice)}
                  </td>
                  <td className="px-4 py-3 text-end font-medium tabular-nums text-foreground">
                    {formatCurrency(Number(line.lineTotal))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="space-y-1.5 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>{ar ? "الإجمالي الفرعي" : "Subtotal"}</span>
            <span className="tabular-nums text-foreground">{formatCurrency(quote.subtotal)}</span>
          </div>
          {quote.inspectionCredit > 0 && (
            <div className="flex justify-between text-success">
              <span>{ar ? "خصم رسوم المعاينة" : "Inspection fee credit"}</span>
              <span className="tabular-nums font-medium">−{formatCurrency(quote.inspectionCredit)}</span>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-border pt-2 text-base font-semibold">
            <span>{ar ? "الإجمالي" : "Total"}</span>
            <span className="tabular-nums text-primary">{formatCurrency(quote.total)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>
              {ar
                ? `المقدم (${Math.round(quote.depositPercent)}%)`
                : `Deposit (${Math.round(quote.depositPercent)}%)`}
            </span>
            <span className="tabular-nums text-foreground">{formatCurrency(quote.depositAmount)}</span>
          </div>
        </div>

        {/* Validity */}
        <p className={cn("text-xs", isExpired ? "font-medium text-destructive" : "text-muted-foreground")}>
          {ar ? "صالح حتى " : "Valid until "}
          {formatCairoDate(quote.validUntil, ar ? "ar" : "en")}
        </p>

        {/* Notes */}
        {quote.notes && (
          <p className="whitespace-pre-line rounded-md bg-surface p-3 text-sm text-muted-foreground">
            {quote.notes}
          </p>
        )}

        {/* Maintenance contract terms */}
        {(quote.contractMonths || quote.visitsPerMonth) && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-md bg-accent/40 p-3 text-sm text-foreground">
            {quote.contractMonths && (
              <span>
                {ar ? `مدة العقد: ${arMonths(quote.contractMonths)}` : `Contract term: ${quote.contractMonths} months`}
              </span>
            )}
            {quote.visitsPerMonth && (
              <span>
                {ar ? `عدد الزيارات: ${quote.visitsPerMonth} شهريًا` : `Visits: ${quote.visitsPerMonth}/month`}
              </span>
            )}
          </div>
        )}

        {isExpired && interactive && (
          <Alert variant="warning">
            <AlertDescription>
              {ar
                ? "العرض انتهت صلاحيته — تواصل معنا لتحديثه"
                : "This quote has expired — contact us to have it updated"}
            </AlertDescription>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {interactive && (
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="electric" disabled={isExpired || accepting} onClick={handleAccept}>
              {accepting ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
              {ar ? "موافقة على العرض" : "Accept quote"}
            </Button>
            <Dialog open={declineOpen} onOpenChange={setDeclineOpen}>
              <DialogTrigger asChild>
                <Button type="button" variant="outline">
                  <XCircle className="size-4" />
                  {ar ? "رفض" : "Decline"}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{ar ? "رفض العرض" : "Decline the quote"}</DialogTitle>
                  <DialogDescription>
                    {ar
                      ? "يمكنك إخبارنا بالسبب (اختياري) لنتمكن من مساعدتك بشكل أفضل."
                      : "You can tell us why (optional) — it helps us do better."}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-1.5">
                  <Label htmlFor="decline-reason">{ar ? "السبب (اختياري)" : "Reason (optional)"}</Label>
                  <Textarea
                    id="decline-reason"
                    value={declineReason}
                    onChange={(e) => setDeclineReason(e.target.value)}
                    rows={4}
                    disabled={declining}
                  />
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDeclineOpen(false)}
                    disabled={declining}
                  >
                    {ar ? "تراجع" : "Cancel"}
                  </Button>
                  <Button type="button" variant="destructive" onClick={handleDecline} disabled={declining}>
                    {declining && <Loader2 className="size-4 animate-spin" />}
                    {ar ? "تأكيد الرفض" : "Confirm decline"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
