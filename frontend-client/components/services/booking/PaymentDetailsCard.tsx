"use client";

import { Landmark } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import type { CabinPaymentDetails } from "@/lib/cabin/types";
import { InstapayPayBox } from "@/components/payments/InstapayPayBox";

/**
 * One read-only label/value row in a bank-details block. Renders nothing when
 * the value is empty.
 *
 * - `code` (default) is for numbers people copy: account number, IBAN,
 *   InstaPay handle. Monospace, LTR, `select-all`, and `break-all` so a
 *   29-character IBAN wraps inside a 390px card instead of overflowing it.
 * - `code={false}` is for names (bank, account holder), which are often
 *   Arabic: body font, natural direction.
 *
 * Phones stack the label over the value; from sm up they sit side by side.
 */
export function DetailRow({
  label,
  value,
  code = true,
}: {
  label: string;
  value?: string | null;
  code?: boolean;
}) {
  if (!value) return null;
  return (
    <div className="flex flex-col items-start gap-0.5 py-2 sm:flex-row sm:justify-between sm:gap-3">
      <span className="shrink-0 text-caption text-muted-foreground">{label}</span>
      {code ? (
        <span
          className="min-w-0 max-w-full select-all break-all font-mono text-small font-medium text-foreground sm:text-end"
          dir="ltr"
        >
          {value}
        </span>
      ) : (
        <span className="min-w-0 max-w-full break-words text-small font-medium text-foreground sm:text-end">
          {value}
        </span>
      )}
    </div>
  );
}

/**
 * The platform bank/InstaPay list, extracted from
 * `components/cabin/CabinDepositCard.tsx` so every payment surface (cabin
 * deposits, service inspection fees, service execution deposits) renders
 * identical markup instead of drifting. Callers supply their own (possibly
 * already-translated) labels, so `CabinDepositCard`'s output is unchanged.
 */
export function BankDetailsRows({
  rows,
}: {
  rows: Array<{ label: string; value?: string | null; code?: boolean }>;
}) {
  return (
    <div className="divide-y divide-border rounded-md border border-border bg-card px-4">
      {rows.map((row) => (
        <DetailRow key={row.label} label={row.label} value={row.value} code={row.code} />
      ))}
    </div>
  );
}

interface PaymentDetailsCardProps {
  /** Platform bank/InstaPay details, or null when unavailable (logged out, or logged in but the admin hasn't set them up yet). */
  details: CabinPaymentDetails | null;
  /** The amount due, shown above the bank details. */
  amount: number;
  /** False when the visitor isn't logged in — payment details require a session (see `apiClient.getServicePaymentDetails`). */
  isLoggedIn: boolean;
  /**
   * Label above the amount. Defaults to "Inspection fee" (the booking
   * wizard's only caller so far). `ReceiptUploadCard` overrides this when
   * it's reused for the execution deposit, so the amount box never says
   * "Inspection fee" while showing a deposit total.
   */
  amountLabel?: { ar: string; en: string };
}

/**
 * Read-only card for step 4 of the booking wizard: the inspection fee due,
 * plus the platform's bank/InstaPay details for the transfer. `details` is
 * null in two different situations that need different copy: logged out
 * (details require a session, per the controller ruling) vs. logged in but
 * the admin hasn't configured them yet (same case `CabinDepositCard`'s
 * `noBankDetails` message covers).
 */
export function PaymentDetailsCard({ details, amount, isLoggedIn, amountLabel }: PaymentDetailsCardProps) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <Card className="border-electric/30">
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-2 rounded-md bg-accent/60 p-4">
          <div>
            <p className="text-caption text-muted-foreground">
              {amountLabel ? L(amountLabel.ar, amountLabel.en) : L("رسوم المعاينة", "Inspection fee")}
            </p>
            <p className="text-h2 font-bold tabular-nums text-foreground" dir="ltr">
              {formatCurrency(amount)}
            </p>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-small font-semibold text-foreground">
            <Landmark className="size-4 text-primary" />
            {L("بيانات التحويل", "Transfer details")}
          </div>
          {details ? (
            <>
              <BankDetailsRows
                rows={[
                  { label: L("اسم البنك", "Bank name"), value: details.bankName, code: false },
                  { label: L("اسم الحساب", "Account name"), value: details.accountName, code: false },
                  { label: L("رقم الحساب", "Account number"), value: details.accountNumber },
                  { label: L("الآيبان", "IBAN"), value: details.iban },
                  { label: L("إنستاباي", "InstaPay"), value: details.instapay },
                ]}
              />
              <InstapayPayBox link={details.instapayLink} className="mt-3" />
            </>
          ) : (
            <Alert variant="warning">
              <AlertDescription>
                {isLoggedIn
                  ? L(
                      "بيانات الدفع غير متوفرة حاليًا. يُرجى التواصل مع الدعم لإتمام التحويل.",
                      "Payment details are unavailable right now. Please contact support to complete the transfer.",
                    )
                  : L(
                      "بيانات التحويل هتظهرلك بعد تسجيل الدخول",
                      "Transfer details will show once you sign in",
                    )}
              </AlertDescription>
            </Alert>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
