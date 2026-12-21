import { Prisma } from '@prisma/client';
import { ChatRequestMessage } from '../chat/chat.service';
import { hideSignInLinks } from './whatsapp-account-tools';

export interface StoredMessage {
  direction: string;
  kind: string;
  status: string;
  body: string;
}

/** The same messages buildHistory keeps — for queries, so unusable rows never eat a window. */
export const USABLE: Prisma.WhatsAppMessageWhereInput = {
  kind: { not: 'NOTIFICATION' },
  NOT: { direction: 'OUT', status: { in: ['FAILED', 'SKIPPED'] } },
};

/** Stored WhatsApp messages (oldest first) → the assistant's chat history. */
export function buildHistory(messages: StoredMessage[]): ChatRequestMessage[] {
  const out: ChatRequestMessage[] = [];
  for (const m of messages) {
    if (m.kind === 'NOTIFICATION') continue;
    if (m.direction === 'OUT' && (m.status === 'FAILED' || m.status === 'SKIPPED')) continue;
    const text = hideSignInLinks((m.body ?? '').trim());
    if (!text) continue;
    const role: ChatRequestMessage['role'] = m.direction === 'IN' ? 'user' : 'model';
    if (!out.length && role === 'model') continue;
    const last = out[out.length - 1];
    if (last && last.role === role) last.text = `${last.text}\n${text}`;
    else out.push({ role, text });
  }
  return out;
}
