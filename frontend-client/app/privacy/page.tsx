import type { Metadata } from "next";
import { PrivacyContent } from "./PrivacyContent";

export const metadata: Metadata = {
  title: "سياسة الخصوصية — Privacy Policy | Montra Marketplace",
  description:
    "سياسة خصوصية مونترا: البيانات التي نجمعها، ورسائل واتساب عبر Meta، ومشاركة رقمك مع التاجر عند التواصل فقط، ووثائق التوثيق، والتخزين السحابي، وحذف الحساب. Montra privacy policy.",
};

export default function PrivacyPage() {
  return <PrivacyContent />;
}
