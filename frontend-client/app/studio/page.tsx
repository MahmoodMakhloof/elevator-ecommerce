import type { Metadata } from "next";
import StudioClient from "./StudioClient";

export const metadata: Metadata = {
  title: { absolute: "صمّم كابينة أسانسير 3D: ديكورات وخامات ومقاسات | مونترا" },
  // The site renders Arabic first (app/layout.tsx), so the shared title is Arabic.
  description:
    "صمّم كابينة مصعد ركاب أو مستشفى أو بضائع أو منزلي بالأبعاد الحقيقية وبصورة ثلاثية الأبعاد، وصدّر الرسومات وملف المواصفات، ثم اطلبها من مونترا.",
  alternates: { canonical: "/studio" },
};

export default function Page() {
  return (
    <>
      {/* The studio draws itself in the browser: its name stands in the page for screen readers and for search. */}
      <h1 className="sr-only">صمّم كابينة الأسانسير 3D: أشكال وخامات وديكورات بالمقاس الحقيقي</h1>
      <StudioClient />
    </>
  );
}
