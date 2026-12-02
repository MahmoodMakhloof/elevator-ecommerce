import type { Metadata } from "next";
import { DirectoryClient } from "./DirectoryClient";

export const metadata: Metadata = {
  title: "فنيو وشركات المصاعد الموثّقون — مونترا",
  description: "دليل فنيي وشركات تركيب وصيانة المصاعد الموثّقين في مصر والدول العربية. قارن التقييمات واطلب عروضًا من عدة فنيين.",
};

export default function TechniciansPage() {
  return <DirectoryClient />;
}
