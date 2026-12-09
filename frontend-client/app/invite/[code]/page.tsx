import type { Metadata } from "next";
import { InviteLanding } from "./InviteLanding";

/** «هات زميلك» link target (growth item 4). Personal links: not indexed. */
export const metadata: Metadata = {
  title: "دعوة إلى مونترا",
  description: "زميلك دعاك إلى مونترا، سوق المصاعد المفتوح.",
  robots: { index: false, follow: false },
};

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const clean = /^[A-Za-z0-9]{4,12}$/.test(code) ? code.toUpperCase() : null;
  return <InviteLanding code={clean} />;
}
