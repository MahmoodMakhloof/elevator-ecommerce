import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-bold">الصفحة غير موجودة</h1>
      <p className="text-muted-foreground">قد يكون الرابط غير صحيح أو تم نقل الصفحة.</p>
      <Button asChild><Link href="/dashboard">العودة إلى لوحة التحكم</Link></Button>
    </main>
  );
}
