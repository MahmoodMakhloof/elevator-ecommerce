"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { captureException } from "@/lib/monitoring";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    captureException(error, { mechanism: "next.error-boundary", tags: { digest: error.digest } });
  }, [error]);
  return (
    <div role="alert" className="flex min-h-[400px] flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">تعذر عرض الصفحة</h1>
      <p className="text-muted-foreground">حدث خطأ أثناء تحميل البيانات. يرجى المحاولة مرة أخرى.</p>
      <Button onClick={reset}>إعادة المحاولة</Button>
    </div>
  );
}
