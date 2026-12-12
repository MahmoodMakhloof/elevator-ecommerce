import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo/site";

// The page is a client component, so its metadata lives here. Without it the
// free BOM tool, which robots.ts explicitly allows, was indexed with the
// site-wide default title.
const title = "أداة قائمة مواد المصعد مجانًا — مونترا";
const description =
  "اكتب مواصفات العمارة والمصعد واحصل على قائمة مواد تقدر تعدّلها وتنزّلها Excel أو تحوّلها لمناقصة. مجانًا ومن غير تسجيل.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: `${SITE_URL}/projects/tool` },
  openGraph: { type: "website", title, description, url: `${SITE_URL}/projects/tool`, locale: "ar_EG" },
};

export default function BomToolLayout({ children }: { children: React.ReactNode }) {
  return children;
}
