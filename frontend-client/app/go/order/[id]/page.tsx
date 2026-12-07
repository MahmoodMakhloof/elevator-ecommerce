import type { Metadata } from "next";
import { GoOrderClient } from "./GoOrderClient";

export const metadata: Metadata = {
  title: "طلبك — مونترا",
  robots: { index: false, follow: false },
};

/**
 * Neutral order link (the fixed URL of the WhatsApp «montra_order_update»
 * button, docs/WHATSAPP_TEMPLATES.md): /go/order/<id> opens the store order
 * or the cabin order with that id, whichever is mine.
 */
export default function GoOrderPage() {
  return <GoOrderClient />;
}
