import type { Metadata } from "next";
import { LandingRequest } from "./LandingRequest";

const TITLE = "اطلب قطعة المصعد واستلم عروض التجار — مونترا";
const DESCRIPTION = "صوّر القطعة أو سجّل رسالة صوتية، وهتوصلك عروض أسعار من تجار في بلدك. مجاناً وبدون التزام.";

// A paid-traffic landing page: not for search results.
export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  robots: { index: false, follow: true },
  openGraph: { title: TITLE, description: DESCRIPTION, type: "website" },
};

export default function LandingRequestPage() {
  return <LandingRequest />;
}
