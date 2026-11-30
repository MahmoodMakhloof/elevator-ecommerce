import type { Metadata } from "next";
import { RequestJobClient } from "./RequestJobClient";

export const metadata: Metadata = {
  title: "اطلب فني مصاعد — مونترا",
  description: "اطلب فني تركيب أو صيانة أو إصلاح مصاعد وتلقَّ عروضًا من فنيين وشركات موثّقين.",
};

export default function RequestJobPage() {
  return <RequestJobClient />;
}
