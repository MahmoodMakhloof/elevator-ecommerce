import type { Metadata } from "next";
import CartShareClient from "./CartShareClient";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "سلتك الجاهزة — مونترا",
    // A private link the WhatsApp assistant sent one customer: never indexed.
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <CartShareClient token={token} />;
}
