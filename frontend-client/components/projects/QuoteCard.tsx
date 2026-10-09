"use client";

import { useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Clock3, Eye } from "lucide-react";

export interface MontraQuote {
  id: string;
  customerPrice: number;
  deliveryDays: number;
  status: "PUBLISHED" | "ACCEPTED";
  publishedAt: string;
}

interface QuoteCardProps {
  quote: MontraQuote | null;
  /** Localised strings from t.projectDetails.quote */
  t: Record<string, string>;
  formatPrice: (value: number) => string;
  onAccept: () => Promise<void>;
  onReject: (reason: string) => Promise<void>;
  orderHref?: string;
}

/**
 * The customer's single view of pricing: one Montra quotation. Which supplier
 * sits behind it is Montra's decision and is never shown here.
 */
export function QuoteCard({ quote, t, formatPrice, onAccept, onReject, orderHref }: QuoteCardProps) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  if (!quote) {
    return (
      <Card className="p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent">
            <Clock3 className="size-5 text-primary" />
          </div>
          <div>
            <h3 className="text-lg font-semibold tracking-tight">{t.preparingTitle}</h3>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {t.preparingBody}
            </p>
          </div>
        </div>
      </Card>
    );
  }

  if (quote.status === "ACCEPTED") {
    return (
      <Card className="border-success/30 bg-success-soft/40 p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-success-soft ring-1 ring-success/30">
              <CheckCircle2 className="size-6 text-success" />
            </div>
            <div>
              <h3 className="text-lg font-semibold tracking-tight">{t.acceptedTitle}</h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                {t.acceptedBody}
              </p>
            </div>
          </div>
          {orderHref && (
            <Button variant="electric" size="lg" asChild className="w-fit">
              <Link href={orderHref}>
                <Eye className="size-5" />
                {t.viewOrderBtn}
              </Link>
            </Button>
          )}
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8">
      <Badge variant="electric">{t.offeredBadge}</Badge>
      <h3 className="mt-3 text-lg font-semibold tracking-tight">{t.offeredTitle}</h3>

      <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-md border border-border bg-surface p-4">
          <dt className="text-xs uppercase tracking-wide text-muted-foreground">
            {t.priceLabel}
          </dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums text-primary">
            {formatPrice(quote.customerPrice)}
          </dd>
        </div>
        <div className="rounded-md border border-border bg-surface p-4">
          <dt className="text-xs uppercase tracking-wide text-muted-foreground">
            {t.deliveryLabel}
          </dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">
            {quote.deliveryDays}{" "}
            <span className="text-base font-medium text-muted-foreground">
              {t.deliveryDays}
            </span>
          </dd>
        </div>
      </dl>

      {rejecting ? (
        <div className="mt-6 space-y-3">
          <h4 className="font-semibold">{t.rejectTitle}</h4>
          <p className="text-sm text-muted-foreground">{t.rejectPrompt}</p>
          <Textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={busy}
          />
          <Button
            variant="destructive"
            disabled={busy || reason.trim().length < 3}
            onClick={async () => {
              setBusy(true);
              try {
                await onReject(reason.trim());
              } finally {
                setBusy(false);
              }
            }}
          >
            {t.rejectConfirm}
          </Button>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap gap-3">
          <Button
            variant="electric"
            size="lg"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onAccept();
              } finally {
                setBusy(false);
              }
            }}
          >
            {t.acceptBtn}
          </Button>
          <Button
            variant="outline"
            size="lg"
            disabled={busy}
            onClick={() => setRejecting(true)}
          >
            {t.rejectBtn}
          </Button>
        </div>
      )}
    </Card>
  );
}
