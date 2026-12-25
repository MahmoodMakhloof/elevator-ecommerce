import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { legacyBookingRedirect } from "@/lib/services/offer-request";

// Owner decision (2026-12-06): Montra no longer books paid surveys.
// Installation, maintenance, repair and modernization are an open market:
// the customer posts one request and verified technicians and companies
// send offers. Old links (bookmarks, ads, the calculator, shared messages)
// land on that request with the matching service pre-selected.
//
// The retired wizard (`BookServiceContent.tsx`) and its components stay in
// the tree: customers with bookings made before the change still follow
// them in /service-requests, and admin still manages them.
export const metadata: Metadata = {
  title: { absolute: "اطلب عروض فنيين وشركات | مونترا" },
  robots: { index: false, follow: false },
};

export default async function BookServicePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    const v = Array.isArray(value) ? value[0] : value;
    if (typeof v === "string") params.set(key, v);
  }
  redirect(legacyBookingRedirect(params));
}
