"use client";

import { ShieldAlert } from "lucide-react";
import { useI18n } from "@/lib/i18n";

/**
 * Legal notice shown where people hire technicians directly (docs/LEGAL_REVIEW.md —
 * wording still needs a lawyer's review before promotion).
 */
function Notice({ ar, en, testId }: { ar: string; en: string; testId: string }) {
  const { locale } = useI18n();
  return (
    <p data-testid={testId} className="m-0 flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-[13px] leading-[1.7] text-muted-foreground">
      <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
      <span>{locale === "ar" ? ar : en}</span>
    </p>
  );
}

/** Technician / company offers: Montra is not a party; the work must follow local safety codes. */
export function ProviderDisclaimer() {
  return (
    <Notice
      testId="provider-disclaimer"
      ar="مونترا ليست طرفًا في الاتفاق بينك وبين الفني أو الشركة. اتفقا كتابةً على السعر والضمان، ويجب أن يتم أي عمل على المصعد وفق اشتراطات السلامة والأكواد المحلية وبواسطة فني مؤهل."
      en="Montra is not a party to your agreement with the technician or company. Agree price and warranty in writing; any work on a lift must follow local safety rules and codes and be done by a qualified technician."
    />
  );
}

