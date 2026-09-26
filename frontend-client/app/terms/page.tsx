import type { Metadata } from "next";
import { TermsContent } from "./TermsContent";

export const metadata: Metadata = {
  title: "شروط الاستخدام — Terms of Use | Montra Marketplace",
  description:
    "شروط استخدام منصّة مونترا ماركت بليس: الحسابات، الطلبات والدفع بالتحويل البنكي أو إنستاباي، التزامات الموردين، سياسة الإرجاع، وحدود المسؤولية.",
};

export default function TermsPage() {
  return <TermsContent />;
}
