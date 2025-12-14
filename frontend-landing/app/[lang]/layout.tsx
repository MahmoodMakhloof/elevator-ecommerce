import type { ReactNode } from "react";
import type { Locale } from "@/lib/i18n/config";
import { isRTL } from "@/lib/i18n/config";

export default function LangLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: { lang: Locale };
}) {
  const dir = isRTL(params.lang) ? "rtl" : "ltr";
  return (
    <html lang={params.lang} dir={dir}>
      <body className="min-h-screen bg-background text-foreground">{children}</body>
    </html>
  );
}
