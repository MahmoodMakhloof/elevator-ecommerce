import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo/site";
import { AboutContent } from "./AboutContent";

const TITLE = "عن مونترا: سوق المصاعد المفتوح في العالم العربي";
const DESCRIPTION =
  "مونترا تجمع أصحاب المصاعد بتجار وفنيين وشركات ومصانع موثّقين في بلدهم. اطلب عروض أسعار مجانًا، قارن، واختر وتعامل مباشرة.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/about` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/about`, type: "website" },
};

export default function AboutPage() {
  return <AboutContent />;
}
