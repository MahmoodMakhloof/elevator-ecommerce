import { redirect } from "next/navigation";

/** Kept so existing bookmarks land on the right tab of the unified screen. */
export default function SystemSettingsRedirect() {
  redirect("/dashboard/settings?tab=system");
}
