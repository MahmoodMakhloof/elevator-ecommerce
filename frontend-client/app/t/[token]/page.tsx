import type { Metadata } from "next";
import { TrackPage } from "./TrackPage";

// Private, one per request: never indexed, never leaks the token as a referrer.
export const metadata: Metadata = {
  title: { absolute: "تابع طلبك — مونترا" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function TrackRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <TrackPage token={token} />;
}
