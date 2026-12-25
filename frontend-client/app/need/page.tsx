import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo/site";
import { NeedChoices } from "@/components/needs/NeedChoices";

export const metadata: Metadata = {
  title: { absolute: "اطلب قطعة غيار أو فني أو تركيب أسانسير | مونترا" },
  description: "قطعة غيار، أو إصلاح وصيانة وتركيب، أو مناقصة لمشروع كامل: اختر ما تحتاجه للمصعد وابدأ طلبك بضغطة واحدة.",
  alternates: { canonical: `${SITE_URL}/need` },
};

export default function NeedPage() {
  return <NeedChoices />;
}
