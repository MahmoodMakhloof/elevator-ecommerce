import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo/site";
import { TermsContent } from "./TermsContent";

export const metadata: Metadata = {
  title: { absolute: "شروط الاستخدام (Terms of Use) | مونترا" },
  alternates: { canonical: `${SITE_URL}/terms` },
  description:
    "شروط استخدام مونترا: السوق المفتوح ودور المنصة كوسيط فقط، الفنيون والمناقصات والمستعمل والكبائن، طلبات المتجر والدفع، التزامات التجار، قواعد التقييم، المحتوى الممنوع، الإشراف، وحذف الحساب.",
};

export default function TermsPage() {
  return <TermsContent />;
}
