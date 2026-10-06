"use client";

import { Check } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Display-only progress for the checkout form. It mirrors the page's numbered
 * sections (contact · address · payment) plus the order summary as "review";
 * it never gates anything — submission rules stay in the page.
 */
export function CheckoutSteps({
  contactDone,
  addressDone,
}: {
  contactDone: boolean;
  addressDone: boolean;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";

  const steps = [
    { href: "#checkout-contact", label: ar ? "التواصل" : "Contact", done: contactDone },
    { href: "#checkout-address", label: ar ? "العنوان" : "Address", done: addressDone },
    // The transfer amount always has a valid choice (FULL by default).
    { href: "#checkout-payment", label: ar ? "الدفع" : "Payment", done: contactDone && addressDone },
    { href: "#checkout-summary", label: ar ? "المراجعة" : "Review", done: false },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <nav aria-label={ar ? "خطوات إتمام الطلب" : "Checkout steps"} className="mb-6 md:mb-8">
      <ol className="grid grid-cols-4 gap-2">
        {steps.map((step, i) => {
          const active = i === current;
          return (
            <li key={step.href} className="min-w-0">
              <a
                href={step.href}
                aria-current={active ? "step" : undefined}
                className="group flex min-h-11 flex-col gap-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className={cn(
                    "h-1 w-full rounded-full transition-colors",
                    step.done || active ? "bg-primary" : "bg-border"
                  )}
                />
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-caption font-bold tabular-nums",
                      step.done
                        ? "bg-primary text-primary-foreground"
                        : active
                          ? "border border-primary text-primary"
                          : "border border-border text-muted-foreground"
                    )}
                  >
                    {step.done ? <Check className="h-3 w-3" aria-hidden /> : i + 1}
                  </span>
                  <span
                    className={cn(
                      "truncate text-caption font-medium sm:text-small",
                      step.done || active ? "text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {step.label}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
