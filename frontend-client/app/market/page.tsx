import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo/site";
import { MarketLanding } from "./MarketLanding";

const TITLE = "اطلب أي قطعة مصاعد واستلم عروض أسعار من التجار — مونترا";
const DESCRIPTION =
  "صوّر القطعة أو سجّل رسالة صوتية، وتصلك عروض أسعار من تجار قطع غيار المصاعد في بلدك. قارن واختر الأنسب وتواصل مع التاجر مباشرة — مجاناً.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/market` },
  openGraph: { title: TITLE, description: DESCRIPTION, type: "website" },
};

export default function MarketPage() {
  return <MarketLanding />;
}
