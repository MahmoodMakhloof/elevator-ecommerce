"use client";

import { Check } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { SERVICE_TYPE_META } from "@/lib/services/labels";
import type { ServicesConfig, ServiceType } from "@/lib/services/types";
import { formatCurrency, cn } from "@/lib/utils";

const TYPES: ServiceType[] = [
  "NEW_INSTALLATION",
  "REPAIR",
  "MAINTENANCE_CONTRACT",
  "MODERNIZATION",
];

interface Props {
  config: ServicesConfig | null;
  value: ServiceType | undefined;
  onChange: (type: ServiceType) => void;
  /** True once the customer has tried "التالي" on this step while it was invalid. */
  showErrors: boolean;
}

/** Step 1: pick one of the four service types, with its inspection fee. */
export function StepType({ config, value, onChange, showErrors }: Props) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const typeInvalid = showErrors && !value;

  return (
    <div>
      <h2 className="text-lg font-bold text-foreground">
        {L("اختار نوع الخدمة", "Choose the service type")}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {L(
          "كل الخدمات بتبدأ بمعاينة هندسية على أرض الواقع.",
          "Every service starts with an on-site engineering survey.",
        )}
      </p>
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {TYPES.map((type) => {
          const meta = SERVICE_TYPE_META[type];
          const Icon = meta.icon;
          const minFee = config?.minFees?.[type];
          const selected = value === type;
          return (
            <Card
              key={type}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              onClick={() => onChange(type)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onChange(type);
                }
              }}
              className={cn(
                "cursor-pointer transition-shadow hover:shadow-md",
                selected ? "border-2 border-primary bg-accent/30" : "border border-border",
              )}
            >
              <CardContent className="flex flex-col gap-3 p-5">
                <div className="flex items-start justify-between">
                  <span className="flex size-11 items-center justify-center rounded-lg bg-electric/10 text-electric">
                    <Icon className="size-5" />
                  </span>
                  {selected && (
                    <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="size-3.5" />
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    {locale === "ar" ? meta.ar : meta.en}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    {locale === "ar" ? meta.descAr : meta.descEn}
                  </p>
                </div>
                <p className="text-sm font-semibold text-electric">
                  {minFee != null
                    ? `${L("رسوم المعاينة من", "Inspection fee from")} ${formatCurrency(minFee)}`
                    : L("السعر حسب المحافظة", "Price depends on the governorate")}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
      {typeInvalid && (
        <p className="mt-3 text-xs text-destructive" data-invalid="true">
          {L("اختار نوع الخدمة عشان تكمل", "Choose a service type to continue")}
        </p>
      )}
    </div>
  );
}
