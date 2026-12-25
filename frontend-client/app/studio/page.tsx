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
  return <StudioClient />;
}
