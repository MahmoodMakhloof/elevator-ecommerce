import { redirect } from "next/navigation";

/** Kept so existing bookmarks land on the right tab of the unified screen. */
export default function CompanySettingsRedirect() {
  redirect("/dashboard/settings?tab=company");
}
