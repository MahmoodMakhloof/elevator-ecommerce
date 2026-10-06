"use client";

import { useState } from "react";
import { CheckCircle2, FileText, Loader2, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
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
import { RequestCardHeading } from "@/components/services/request/RequestCardHeading";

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
      <CardContent className="space-y-5 p-5 md:p-6">
        <RequestCardHeading icon={FileText} title={ar ? "عرض السعر" : "Quote"} />

        {/* Lines table — on phones the unit price folds under the item so the
            table fits 390px without sideways scrolling. */}
        <Table>
          <THead>
            <tr>
              <TH>{ar ? "البند" : "Item"}</TH>
              <TH className="px-3 text-end">{ar ? "الكمية" : "Qty"}</TH>
              <TH className="hidden px-3 text-end sm:table-cell">{ar ? "سعر الوحدة" : "Unit price"}</TH>
              <TH className="text-end">{ar ? "الإجمالي" : "Total"}</TH>
            </tr>
          </THead>
          <TBody>
            {quote.lines.map((line, idx) => (
              <TR key={idx}>
                <TD className="text-foreground">
                  {line.description}
                  <span className="mt-0.5 block text-caption tabular-nums text-muted-foreground sm:hidden">
                    {formatCurrency(line.unitPrice)}
                  </span>
                </TD>
                <TD className="px-3 text-end tabular-nums text-muted-foreground">{line.quantity}</TD>
                <TD className="hidden px-3 text-end tabular-nums text-muted-foreground sm:table-cell">
                  {formatCurrency(line.unitPrice)}
                </TD>
                <TD className="whitespace-nowrap text-end font-medium tabular-nums text-foreground">
                  {formatCurrency(Number(line.lineTotal))}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>

        {/* Totals */}
        <div className="space-y-1.5 text-small">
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
          <div className="flex items-center justify-between border-t border-border pt-2 text-body font-semibold">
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
        <p className={cn("text-caption", isExpired ? "font-medium text-destructive" : "text-muted-foreground")}>
          {ar ? "صالح حتى " : "Valid until "}
          {formatCairoDate(quote.validUntil, ar ? "ar" : "en")}
        </p>

        {/* Notes */}
        {quote.notes && (
          <p className="whitespace-pre-line rounded-md bg-surface p-3 text-small text-muted-foreground">
            {quote.notes}
          </p>
        )}

        {/* Maintenance contract terms */}
        {(quote.contractMonths || quote.visitsPerMonth) && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-md bg-accent/40 p-3 text-small text-foreground">
            {quote.contractMonths && (
              <span>
                {ar ? `مدة العقد: ${quote.contractMonths} شهر` : `Contract term: ${quote.contractMonths} months`}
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
                ? "العرض انتهت صلاحيته — تواصل معانا لتحديثه"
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
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button type="button" variant="electric" size="touch" disabled={isExpired || accepting} onClick={handleAccept}>
              {accepting ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
              {ar ? "موافقة على العرض" : "Accept quote"}
            </Button>
            <Dialog open={declineOpen} onOpenChange={setDeclineOpen}>
              <DialogTrigger asChild>
                <Button type="button" variant="outline" size="touch">
                  <XCircle className="size-4" />
                  {ar ? "رفض" : "Decline"}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{ar ? "رفض العرض" : "Decline the quote"}</DialogTitle>
                  <DialogDescription>
                    {ar
                      ? "ممكن تقولنا السبب (اختياري) عشان نقدر نساعدك أكتر."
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
                    size="touch"
                    onClick={() => setDeclineOpen(false)}
                    disabled={declining}
                  >
                    {ar ? "تراجع" : "Cancel"}
                  </Button>
                  <Button type="button" variant="destructive" size="touch" onClick={handleDecline} disabled={declining}>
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
