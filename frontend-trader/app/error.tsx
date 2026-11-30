"use client";

import { useEffect } from "react";
import { captureException } from "@/lib/monitoring";

/**
 * Route-level error boundary. Prevents a thrown server/client component from
 * producing an opaque full-page crash — shows a recoverable UI instead.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[route error]", error);
    captureException(error, { mechanism: "next.error-boundary", tags: { digest: error.digest } });
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h2 className="text-xl font-bold text-foreground">حدث خطأ ما</h2>
      <p className="text-sm text-muted-foreground">
        تعذّر تحميل هذا القسم. حاول مرة أخرى. (Something went wrong — please try again.)
      </p>
      <button
        onClick={reset}
        className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
      >
        إعادة المحاولة
      </button>
    </div>
  );
}
