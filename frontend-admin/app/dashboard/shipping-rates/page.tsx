import { redirect } from "next/navigation";

/** Kept so existing bookmarks land on the right tab of the unified screen. */
export default function ShippingRatesRedirect() {
  redirect("/dashboard/settings?tab=shipping");
}
