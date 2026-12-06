/** «مساعد مونترا» in the trader portal: the chat contract (backend/src/chat). */

export interface ChatTurn {
  role: "user" | "model";
  text: string;
}

/**
 * Cards the assistant attaches to a reply (backend/src/chat/agent/chat-cards.ts).
 * Labels arrive localized; links say where each surface opens the thing.
 */
export interface ChatCardLink {
  /** frontend-client path */
  web?: string;
  /** frontend-trader path (business users) */
  portal?: string;
  /** app route (not used on the web) */
  app?: string;
}

export type ChatCardTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface ChatInfoCard {
  kind: "order" | "request" | "job" | "cabin_order" | "ticket" | "wallet" | "rewards" | "cart" | "inbox" | "done" | "link";
  id?: string;
  title: string;
  subtitle?: string;
  badge?: { label: string; tone: ChatCardTone };
  amount?: { value: number; currency: string };
  meta?: string[];
  link?: ChatCardLink;
}

export interface ChatListRow {
  id: string;
  title: string;
  subtitle?: string;
  amount?: { value: number; currency: string };
  badges?: { label: string; tone: ChatCardTone }[];
  link?: ChatCardLink;
}

export interface ChatListCard {
  kind: "offers" | "list";
  id?: string;
  title: string;
  subtitle?: string;
  rows: ChatListRow[];
  link?: ChatCardLink;
}

export interface ChatContactCard {
  kind: "contact";
  title: string;
  subtitle?: string;
  phone: string | null;
  whatsappUrl: string | null;
  link?: ChatCardLink;
}

export interface ChatConfirmCard {
  kind: "confirm";
  actionId: string;
  action: string;
  title: string;
  lines: string[];
  amount?: { value: number; currency: string };
  note?: string;
  expiresAt: string;
  confirmLabel: string;
  cancelLabel: string;
}

export type ChatCard = ChatInfoCard | ChatListCard | ChatContactCard | ChatConfirmCard;

/** POST /chat/actions/:id/confirm | cancel */
export interface ChatActionResult {
  status: "DONE" | "CANCELLED";
  message: string;
  cards: ChatCard[];
  cart?: { removeItemIds: string[] };
}

export interface ChatResponse {
  reply: string;
  conversationId: string;
  cards?: ChatCard[];
}
