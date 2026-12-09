import type { Metadata } from "next";
import { TraderLinkPage } from "./TraderLinkPage";

// Private, one per trader and request: never indexed, never leaks the token as a referrer.
export const metadata: Metadata = {
  title: { absolute: "رد على طلب سعر — مونترا" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function TraderLinkRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <TraderLinkPage token={token} />;
}
