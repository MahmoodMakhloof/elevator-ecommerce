import type { Metadata } from "next";
import { EnterPage } from "./EnterPage";

// The one-time sign-in link the WhatsApp bot sends (backend auth/login-link.service.ts). The token
// is in the URL fragment, so no server, log or referrer ever sees it.
export const metadata: Metadata = {
  title: { absolute: "الدخول إلى حسابك — مونترا" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function EnterRoute() {
  return <EnterPage />;
}
