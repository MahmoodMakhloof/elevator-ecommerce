import type { Metadata } from "next";
import { TermsContent } from "./TermsContent";

export const metadata: Metadata = {
  title: "شروط الاستخدام — Terms of Use | Montra Marketplace",
  description:
    "شروط استخدام مونترا: السوق المفتوح ودور المنصة كوسيط فقط، الفنيون والمناقصات والمستعمل والكبائن، طلبات المتجر والدفع، التزامات التجار، قواعد التقييم، المحتوى الممنوع، الإشراف، وحذف الحساب.",
};

export default function TermsPage() {
  return <TermsContent />;
}
