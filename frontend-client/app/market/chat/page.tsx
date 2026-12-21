import type { Metadata } from "next";
import { ChatInboxClient } from "./ChatInboxClient";

export const metadata: Metadata = { title: "محادثاتي", robots: { index: false, follow: false } };

export default function MarketChatInboxPage() {
  return <ChatInboxClient />;
}
