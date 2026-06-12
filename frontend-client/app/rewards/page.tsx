import type { Metadata } from "next";
import { RewardsContent } from "./RewardsContent";

export const metadata: Metadata = {
  title: "مكافآت مونترا — Montra Rewards | Montra Marketplace",
  description:
    "كل ما تشتري أكتر… توفّر أكتر. برنامج مكافآت مونترا يرقّيك تلقائياً حسب مشترياتك المُسلّمة: درجة فضي بخصم ١٪ ودرجة ذهبي بخصم ٢٪ تلقائي على كل طلب — من غير كوبونات.",
};

export default function RewardsPage() {
  return <RewardsContent />;
}
