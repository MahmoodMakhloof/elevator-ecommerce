"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/ui/error-state";
import { useI18n } from "@/lib/i18n";

/** Shown when the blog API can't be reached; retry re-runs the server render. */
export function BlogLoadError() {
  const router = useRouter();
  const { locale } = useI18n();
  return (
    <ErrorState
      title={locale === "ar" ? "مقدرناش نحمّل المقالات" : "We couldn't load the articles"}
      description={
        locale === "ar"
          ? "حصلت مشكلة في الاتصال. جرّب تاني بعد لحظات."
          : "There was a connection problem. Please try again in a moment."
      }
      onRetry={() => router.refresh()}
    />
  );
}
