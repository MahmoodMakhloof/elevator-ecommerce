import type { Metadata } from "next";
import { PrivacyContent } from "./PrivacyContent";

export const metadata: Metadata = {
  title: "سياسة الخصوصية — Privacy Policy | Montra Marketplace",
  description:
    "سياسة خصوصية مونترا ماركت بليس: البيانات اللي بنجمعها، أغراض استخدامها، مشاركتها مع المورد المنفّذ لطلبك فقط، والتزامنا بقانون حماية البيانات الشخصية المصري رقم ١٥١ لسنة ٢٠٢٠.",
};

export default function PrivacyPage() {
  return <PrivacyContent />;
}
