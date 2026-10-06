import type { Metadata } from "next";
import { AboutContent } from "./AboutContent";

export const metadata: Metadata = {
  title: "من نحن",
  description:
    "مونترا شركة مصاعد متكاملة في مصر: تركيب مصاعد جديدة، صيانة وإصلاح وعقود شهرية، تصميم كبائن من استوديو الكبائن، وقطع غيار أصلية بضمان مكتوب.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return <AboutContent />;
}
