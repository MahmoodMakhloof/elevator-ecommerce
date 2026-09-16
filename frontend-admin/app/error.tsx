"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="flex min-h-[400px] flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">تعذر عرض الصفحة</h1>
      <p className="text-muted-foreground">حدث خطأ أثناء تحميل البيانات. يرجى المحاولة مرة أخرى.</p>
      <Button onClick={reset}>إعادة المحاولة</Button>
    </div>
  );
}
