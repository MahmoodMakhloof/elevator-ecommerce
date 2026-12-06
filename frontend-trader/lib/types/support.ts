/** Support tickets (backend SupportService). */

export type SupportStatus = "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";

export interface SupportTicket {
  id: string;
  userId: string;
  /** Subject. */
  title: string;
  /** Original description; shown as the first bubble of the thread. */
  message: string;
  /** Free text on the backend; the portal stores a SUPPORT_CATEGORY code. */
  category?: string | null;
  status: SupportStatus;
  attachments?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicketMessage {
  id: string;
  ticketId: string;
  authorUserId: string;
  authorRole: string;
  /** Admin replies arrive already renamed to the support team. */
  authorName: string | null;
  isMine: boolean;
  body: string;
  /** Up to 4 photo URLs sent with this reply (empty when none). */
  attachments?: string[];
  createdAt: string;
  ticketStatus: SupportStatus;
}

export interface CreateTicketInput {
  title: string;
  message: string;
  category?: string;
  /** JSON array string of uploaded image URLs (lib/support serializeAttachments). */
  attachments?: string;
}
