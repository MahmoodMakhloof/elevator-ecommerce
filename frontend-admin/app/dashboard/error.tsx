"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/admin";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="py-10">
      <ErrorState
        title="حدث خطأ غير متوقع في هذه الصفحة"
        description="تم تسجيل المشكلة. أعد المحاولة، وإن تكررت تواصل مع الدعم الفني."
        onRetry={reset}
      />
    </div>
  );
}
