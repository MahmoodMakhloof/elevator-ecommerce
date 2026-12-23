import type { Metadata } from "next";
import { NeedChoices } from "@/components/needs/NeedChoices";

export const metadata: Metadata = {
  title: "ماذا تحتاج؟",
  description: "قطعة غيار، أو إصلاح وصيانة وتركيب، أو مناقصة لمشروع كامل: اختر ما تحتاجه للمصعد وابدأ طلبك بضغطة واحدة.",
};

export default function NeedPage() {
  return <NeedChoices />;
}
