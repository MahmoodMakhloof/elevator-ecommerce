"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { isValidInstapayLink } from "@/lib/payments/instapay";

interface InstapayPayBoxProps {
  /** The platform's InstaPay payment link, from companyAccount / payment details. */
  link?: string | null;
  className?: string;
}

/**
 * One-tap InstaPay payment: a button that opens the link (the InstaPay app
 * picks it up on mobile), a QR code of the same link for paying from another
 * phone, and a copy button. The QR is hidden on phones — the customer would be
 * scanning with the device they are holding. Renders nothing without a valid
 * link; the bank details above it remain the fallback.
 */
export function InstapayPayBox({ link, className }: InstapayPayBoxProps) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const [copied, setCopied] = useState(false);

  if (!link || !isValidInstapayLink(link)) return null;
  const href = link.trim();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (insecure context / permissions): the link is still on the button.
    }
  };

  return (
    <div className={cn("rounded-lg border border-border bg-card p-4", className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-3">
          <div>
            <p className="text-sm font-semibold text-foreground">
              {ar ? "ادفع بإنستاباي" : "Pay with InstaPay"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {ar
                ? "اضغط الزر يفتحلك إنستاباي على حساب المنصة مباشرة، وبعد التحويل ارفع صورة الإيصال."
                : "Tap the button to open InstaPay on the platform account, then upload the receipt after you transfer."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="electric" size="sm">
              <a href={href} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" />
                {ar ? "ادفع بإنستاباي" : "Pay with InstaPay"}
              </a>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={copy}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? (ar ? "تم النسخ" : "Copied") : ar ? "انسخ الرابط" : "Copy link"}
            </Button>
          </div>
        </div>
        <div className="hidden shrink-0 rounded-md bg-white p-2 sm:block">
          <QRCodeSVG value={href} size={120} aria-label={ar ? "كود QR للدفع بإنستاباي" : "InstaPay payment QR code"} />
        </div>
      </div>
    </div>
  );
}
