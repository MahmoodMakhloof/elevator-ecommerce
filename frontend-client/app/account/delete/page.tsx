import type { Metadata } from "next";
import { DeleteAccountInfo } from "./DeleteAccountInfo";

/**
 * Public, no sign-in: Google Play asks for a web URL explaining how to delete
 * a Montra account and what happens to the data. The deletion itself is in
 * the apps (Account → Delete account) and on /profile.
 */
export const metadata: Metadata = {
  title: { absolute: "حذف الحساب (Delete your account) | مونترا" },
  description:
    "كيف تحذف حسابك في مونترا ومونترا للأعمال، وما البيانات التي تُحذف وما الذي نحتفظ به ولماذا. How to delete your Montra account and what happens to your data.",
};

export default function DeleteAccountPage() {
  return <DeleteAccountInfo />;
}
