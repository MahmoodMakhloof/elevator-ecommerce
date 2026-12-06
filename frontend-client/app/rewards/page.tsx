import type { Metadata } from "next";
import { RewardsContent } from "./RewardsContent";

export const metadata: Metadata = {
  title: "مكافآت مونترا — Montra Rewards | Montra Marketplace",
  description:
    "كلما اشتريت أكثر… وفّرت أكثر. برنامج مكافآت مونترا يرقّيك تلقائياً حسب مشترياتك المُسلّمة: درجة فضي بخصم 1% ودرجة ذهبي بخصم 2% تلقائيًا على كل طلب — دون كوبونات.",
};

export default function RewardsPage() {
  return <RewardsContent />;
}
