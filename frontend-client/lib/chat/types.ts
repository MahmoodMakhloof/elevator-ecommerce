export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface ChatPart {
  itemId: string;
  name: string;
  nameAr: string | null;
  price: number;
  inStock: boolean;
  image: string | null;
  category: string | null;
  slug?: string | null;
}

export interface RecentProduct {
  name: string;
  slug: string | null;
}

export interface ChatAction {
  type: 'add_to_cart';
  itemId: string;
  price: number;
  quantity: number;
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
  parts: ChatPart[];
  actions: ChatAction[];
  /** Absent on older servers. */
  cards?: ChatCard[];
  conversationId: string;
  /** Conversation summary to send back next turn (server-built, ≤ 500 chars). */
  summary?: string | null;
  /** How many leading turns of the SENT array the summary now covers. */
  summarizedCount?: number;
  recentProducts?: RecentProduct[];
}

/** What the assistant may act on: the UI language and the device cart (re-priced on the server). */
export interface ChatAgentContext {
  locale?: "ar" | "en";
  cart?: { itemId: string; quantity: number }[];
}
