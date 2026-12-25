import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo/site";
import { RewardsContent } from "./RewardsContent";

export const metadata: Metadata = {
  title: { absolute: "مكافآت مونترا: خصم تلقائي حسب مشترياتك | مونترا" },
  alternates: { canonical: `${SITE_URL}/rewards` },
  description:
    "كلما اشتريت أكثر… وفّرت أكثر. برنامج مكافآت مونترا يرقّيك تلقائياً حسب مشترياتك المُسلّمة: درجة فضي بخصم 1% ودرجة ذهبي بخصم 2% تلقائيًا على كل طلب — دون كوبونات.",
};

export default function RewardsPage() {
  return <RewardsContent />;
}
