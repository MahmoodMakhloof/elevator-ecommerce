import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo/site";
import { ContactContent } from "./ContactContent";

const TITLE = "تواصل مع مونترا";
const DESCRIPTION = "اتصل بنا أو راسلنا على واتساب أو البريد الإلكتروني، وتصفّح الأسئلة الشائعة عن طلب القطع والمصاعد.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/contact` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/contact`, type: "website" },
};

export default function ContactPage() {
  return <ContactContent />;
}
