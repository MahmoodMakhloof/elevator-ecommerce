"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { PackageX, CheckCircle2, Clock, Truck, Package, Check } from "lucide-react";

/**
 * Order progress stepper (placed → confirmed → shipped → delivered), or the
 * cancelled notice. Step logic moved verbatim from the order detail page.
 */
export function OrderProgress({ status }: { status: string }) {
  const { locale } = useI18n();
  const isAr = locale === "ar";

  // Visual status timeline / stepper
  const timelineSteps = [
    { key: "PENDING", label: locale === "ar" ? "تم الطلب" : "Placed", icon: Clock },
    { key: "CONFIRMED", label: locale === "ar" ? "مؤكد" : "Confirmed", icon: CheckCircle2 },
    { key: "SHIPPED", label: locale === "ar" ? "تم الشحن" : "Shipped", icon: Truck },
    { key: "DELIVERED", label: locale === "ar" ? "تم التسليم" : "Delivered", icon: Package },
  ];
  const stepOrder = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];
  const isCancelled = (status || "").toUpperCase() === "CANCELLED";
  const isDeliveryFailed = (status || "").toUpperCase() === "DELIVERY_FAILED";
  const currentStepIndex = (() => {
    const s = (status || "").toUpperCase();
    if (s === "PROCESSING") return 1; // treat as confirmed stage
    // The goods left the warehouse; delivery is what failed. Keep the stepper at
    // "Shipped" and explain below, rather than resetting it to "Placed".
    if (s === "DELIVERY_FAILED") return 2;
    const idx = stepOrder.indexOf(s);
    if (idx === -1) return 0;
    // map PROCESSING-ish to confirmed position in the 4-step display
    if (idx >= 4) return 3;
    if (idx >= 3) return 2;
    if (idx >= 1) return 1;
    return 0;
  })();

  if (isCancelled) {
    return (
      <Alert role="status" variant="destructive" className="flex items-center gap-3 [&>svg]:static [&>svg~*]:ps-0">
        <PackageX className="size-5 shrink-0" />
        <AlertDescription className="text-small font-medium text-foreground">
          {isAr ? "تم إلغاء هذا الطلب" : "This order was cancelled"}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Card>
      <CardContent className="p-4 sm:p-6">
        <ol className="flex items-start">
          {timelineSteps.map((step, idx) => {
            const completed = idx < currentStepIndex;
            const current = idx === currentStepIndex;
            const reached = idx <= currentStepIndex;
            const Icon = completed ? Check : step.icon;
            return (
              <li
                key={step.key}
                aria-current={current ? "step" : undefined}
                className="relative flex flex-1 flex-col items-center gap-2 text-center"
              >
                {idx < timelineSteps.length - 1 && (
                  <span
                    aria-hidden
                    className={cn(
                      "absolute top-5 h-0.5 w-[calc(100%-2.5rem)] -translate-y-1/2 ltr:left-[calc(50%+1.25rem)] rtl:right-[calc(50%+1.25rem)]",
                      idx < currentStepIndex ? "bg-success" : "bg-border",
                    )}
                  />
                )}
                <span
                  className={cn(
                    "relative flex size-10 items-center justify-center rounded-full border-2 transition-colors",
                    completed && "border-success bg-success-soft text-success",
                    current &&
                      (isDeliveryFailed
                        ? "border-destructive bg-destructive text-destructive-foreground"
                        : "border-primary bg-primary text-primary-foreground shadow-sm"),
                    !reached && "border-border bg-surface text-muted-foreground",
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span
                  className={cn(
                    "text-caption font-medium sm:text-small",
                    reached ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
        {isDeliveryFailed && (
          <Alert role="status" variant="destructive" className="mt-5 flex items-center gap-3 p-3 [&>svg]:static [&>svg~*]:ps-0">
            <PackageX className="size-5 shrink-0" />
            <AlertDescription className="text-small font-medium text-foreground">
              {isAr
                ? "لم نتمكن من تسليم طلبك. سنتواصل معك لتحديد موعد تسليم جديد."
                : "We couldn't deliver your order. We'll contact you to arrange a new delivery."}
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
