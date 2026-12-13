/** Managed-market chat (backend/src/market-chat): the shapes the REST routes and the socket send. */

export type ChatSide = "CUSTOMER" | "TRADER" | "ADMIN";

export interface ChatAttachment {
  url: string;
  [k: string]: unknown;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  senderRole: "CUSTOMER" | "TRADER" | "SYSTEM";
  kind: "TEXT" | "IMAGE" | "SYSTEM" | "INVOICE";
  /** For kind INVOICE: the invoice this message announces (read it through the invoice routes). */
  invoiceId?: string | null;
  body: string;
  attachments: ChatAttachment[];
  masked: boolean;
  createdAt: string;
}

export interface ChatThreadMeta {
  id: string;
  requestId: string;
  side: ChatSide;
  requestTitle: string;
  requestReference: string;
  requestStatus: string;
  /** «تاجر #N» for the customer, «العميل» for the trader. */
  counterpart: string;
  chatOpen: boolean;
  unread: number;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
}

export interface ChatThreadRow {
  id: string;
  requestId: string;
  side: ChatSide;
  requestTitle: string;
  requestReference: string;
  requestStatus: string;
  counterpart: string;
  unread: number;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
}

export interface ChatHistory {
  items: ChatMessage[];
  hasMore: boolean;
  nextBefore: string | null;
}

export interface ChatSendResult {
  message: ChatMessage;
  masked: boolean;
  notice: ChatMessage | null;
}

/** What the hook needs from an app's API client (each app wires its own). */
export interface ChatApi {
  threads(params?: { side?: "customer" | "trader"; page?: number; limit?: number }): Promise<{ items: ChatThreadRow[]; total: number; page: number; limit: number }>;
  unread(): Promise<{ customer: number; trader: number }>;
  openThread(offerId: string): Promise<ChatThreadMeta>;
  thread(id: string): Promise<ChatThreadMeta>;
  history(id: string, before?: string): Promise<ChatHistory>;
  send(id: string, input: { text?: string; attachments?: string[] }): Promise<ChatSendResult>;
  read(id: string): Promise<{ unread: number }>;
  uploadPhoto(file: File): Promise<{ url: string; signedUrl: string }>;
}

/** The socket path the API serves (nginx proxies it under /api/v1). */
export const MARKET_CHAT_SOCKET_PATH = "/api/v1/market-chat/ws";
