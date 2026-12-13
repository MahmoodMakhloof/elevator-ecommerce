import type { Metadata } from "next";
import { ChatRoomClient } from "./ChatRoomClient";

export const metadata: Metadata = { title: "محادثة — مونترا", robots: { index: false, follow: false } };

export default function MarketChatRoomPage() {
  return <ChatRoomClient />;
}
