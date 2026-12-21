import type { Metadata } from "next";
import { RequestJobClient } from "./RequestJobClient";

export const metadata: Metadata = {
  title: "اطلب فنيًّا أو شركة للمصاعد — مونترا",
  description: "اطلب فنيًّا أو شركة للتركيب أو صيانة أو إصلاح مصاعد وتلقَّ عروضًا من فنيين وشركات موثّقين.",
};

export default function RequestJobPage() {
  return <RequestJobClient />;
}
