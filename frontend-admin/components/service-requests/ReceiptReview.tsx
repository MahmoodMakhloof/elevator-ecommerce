"use client";

import { useState } from "react";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Money } from "@/components/admin";

interface Props {
  title: string;
  amount: number;
  receiptUrl: string | null;
  reference: string | null;
  /** "تأكيد استلام المبلغ" by default; override for the deposit variant. */
  confirmLabel?: string;
  onConfirm: () => Promise<void>;
  onReject: (reason: string) => Promise<void>;
}

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return fallback;
}

/**
 * Receipts are stored privately and served via the authenticated
 * /files/receipts route — the same pattern order-deposits/page.tsx and
 * cabin-orders/[id]/page.tsx use: an <img> pointed straight at the URL, which
 * carries the admin's session cookie because the cookie is host-only to the
 * API host (see auth-cookie-host-scope). No separate fetch/blob dance needed.
 */
export function ReceiptReview({ title, amount, receiptUrl, reference, confirmLabel, onConfirm, onReject }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");

  const handleConfirm = async () => {
    setConfirming(true);
    try {
      await onConfirm();
    } catch (err) {
      toast.error(errorMessage(err, "تعذّر تأكيد استلام المبلغ"));
    } finally {
      setConfirming(false);
    }
  };

  const handleReject = async () => {
    if (reason.trim().length < 3) {
      toast.error("اكتب سبب الرفض");
      return;
    }
    setRejecting(true);
    try {
      await onReject(reason.trim());
      setRejectOpen(false);
      setReason("");
    } catch (err) {
      toast.error(errorMessage(err, "تعذّر رفض الإيصال"));
    } finally {
      setRejecting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-2xl font-bold">
          <Money amount={amount} />
        </p>
        {reference && (
          <p className="text-sm text-muted-foreground">
            مرجع التحويل: <bdi dir="ltr">{reference}</bdi>
          </p>
        )}

        {receiptUrl ? (
          <a href={receiptUrl} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={receiptUrl}
              alt="إيصال الدفع"
              className="max-h-80 w-full rounded-md border border-border object-contain"
            />
          </a>
        ) : (
          <p className="text-sm text-muted-foreground">لا يوجد إيصال بعد</p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button onClick={handleConfirm} disabled={confirming || rejecting || !receiptUrl}>
            {confirming ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            {confirmLabel ?? "تأكيد استلام المبلغ"}
          </Button>
          <Button
            variant="destructive"
            disabled={confirming || rejecting || !receiptUrl}
            onClick={() => setRejectOpen(true)}
          >
            <XCircle className="h-4 w-4" /> رفض
          </Button>
        </div>
      </CardContent>

      <Dialog open={rejectOpen} onOpenChange={(open) => { if (!open) { setRejectOpen(false); setReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>رفض الإيصال</DialogTitle>
            <DialogDescription>سيُطلب من العميل رفع إيصال صحيح. اكتب سبب الرفض.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reject-reason">سبب الرفض</Label>
            <Textarea
              id="reject-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              disabled={rejecting}
              placeholder="مثال: المبلغ ناقص / الإيصال غير واضح"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRejectOpen(false); setReason(""); }} disabled={rejecting}>
              تراجع
            </Button>
            <Button variant="destructive" onClick={handleReject} disabled={rejecting}>
              {rejecting && <Loader2 className="h-4 w-4 animate-spin" />}
              تأكيد الرفض
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
