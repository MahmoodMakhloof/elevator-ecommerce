"use client";

import { Check, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn, formatCurrency } from "@/lib/utils";
import { CheckoutStepHeader } from "./CheckoutStepHeader";
import type { TransferChoice } from "./types";

/**
 * Step 3 — payment. No cash on delivery: a transfer to the platform of the
 * whole total, or (when the admin allows it) a deposit with the balance in
 * cash at the door. Amounts, the deposit switch and the choice are computed
 * by the checkout page and passed in unchanged.
 */
export function PaymentSection({
  amounts,
  depositEnabled,
  depositPercentLabel,
  chosenAmount,
  onChoose,
}: {
  amounts: { full: number; deposit: number; balance: number };
  depositEnabled: boolean;
  depositPercentLabel: number;
  chosenAmount: TransferChoice;
  onChoose: (choice: TransferChoice) => void;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";

  return (
    <section id="checkout-payment" className="scroll-mt-24 p-5 md:p-6">
      <CheckoutStepHeader
        step={3}
        title={ar ? "طريقة الدفع" : "Payment method"}
        description={
          ar
            ? "تحويل بنكي أو إنستاباي على حساب المنصة. الطلب بيتأكد بعد ما الإدارة تراجع إيصال التحويل."
            : "Bank transfer or InstaPay to the platform account. Your order is confirmed once an admin verifies the receipt."
        }
      />
      <div className="space-y-3">
        {(
          [
            {
              key: "FULL" as const,
              label: ar ? "تحويل كامل قيمة الطلب" : "Transfer the full order value",
              amount: amounts.full,
              hint: ar
                ? "الطلب بيتسجّل مدفوع بالكامل أول ما الإدارة تأكد الإيصال. مش هتدفع حاجة للمنتجات عند الاستلام — الشحن بس بيتدفع للمندوب."
                : "The order is marked paid in full once an admin verifies the receipt. Nothing more to pay for the products on delivery — only the shipping fee is paid to the courier.",
            },
            ...(depositEnabled
              ? [
                  {
                    key: "DEPOSIT" as const,
                    label: ar
                      ? `عربون ${depositPercentLabel}% والباقي عند الاستلام`
                      : `${depositPercentLabel}% deposit, balance on delivery`,
                    amount: amounts.deposit,
                    hint: ar
                      ? `هتحوّل ${formatCurrency(amounts.deposit)} دلوقتي، والباقي ${formatCurrency(amounts.balance)} بتدفعه كاش للمندوب عند الاستلام.`
                      : `Transfer ${formatCurrency(amounts.deposit)} now and pay the remaining ${formatCurrency(amounts.balance)} in cash on delivery.`,
                  },
                ]
              : []),
          ]
        ).map((option) => {
          const selected = chosenAmount === option.key;
          return (
            <Button
              key={option.key}
              type="button"
              variant="outline"
              onClick={() => onChoose(option.key)}
              aria-pressed={selected}
              className={cn(
                "h-auto w-full items-start justify-start gap-3 whitespace-normal p-4 text-start font-normal active:translate-y-0",
                selected
                  ? "border-primary bg-accent/40 ring-1 ring-primary hover:border-primary hover:bg-accent/40"
                  : "hover:bg-card"
              )}
            >
              <Landmark
                className={cn(
                  "mt-0.5 !size-5",
                  selected ? "text-primary" : "text-muted-foreground"
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="text-body font-semibold text-foreground">{option.label}</span>
                  <span className="text-body font-semibold tabular-nums text-foreground">
                    {formatCurrency(option.amount)}
                  </span>
                </span>
                <span className="mt-1 block text-small text-muted-foreground">{option.hint}</span>
              </span>
              <Check
                className={cn(
                  "mt-0.5 !size-5 text-primary",
                  selected ? "visible" : "invisible"
                )}
                aria-hidden
              />
            </Button>
          );
        })}
      </div>
      <p className="mt-3 text-caption text-muted-foreground">
        {ar
          ? "بعد تأكيد الطلب هتلاقي بيانات حساب المنصة وزرار الدفع بإنستاباي ورفع الإيصال في صفحة الطلب."
          : "After you place the order, the platform account, the InstaPay button and the receipt upload are on the order page."}
      </p>
    </section>
  );
}
