import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo/site";
import { PrivacyContent } from "./PrivacyContent";

export const metadata: Metadata = {
  title: { absolute: "سياسة الخصوصية (Privacy Policy) | مونترا" },
  alternates: { canonical: `${SITE_URL}/privacy` },
  description:
    "سياسة خصوصية مونترا: البيانات التي نجمعها، ورسائل واتساب عبر Meta، ومشاركة رقمك مع التاجر عند التواصل فقط، ووثائق التوثيق، والتخزين السحابي، وحذف الحساب. Montra privacy policy.",
};

export default function PrivacyPage() {
  return <PrivacyContent />;
}
