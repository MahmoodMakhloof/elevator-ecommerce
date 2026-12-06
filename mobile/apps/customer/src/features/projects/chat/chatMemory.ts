/**
 * Conversation memory protocol of POST /chat/message (port of the web
 * frontend-client/lib/chat/memory.ts). The transcript on screen stays
 * complete; `coveredCount` says how many leading turns the server summary
 * already covers so they are not re-sent, and at most CHAT_MAX_TURNS go up.
 */
import { projectsApi } from '@montra/core';

export interface ChatMemory {
  summary: string | null;
  coveredCount: number;
  recentProducts: projectsApi.RecentProduct[];
  conversationId?: string;
}

export const EMPTY_MEMORY: ChatMemory = { summary: null, coveredCount: 0, recentProducts: [] };

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  parts?: projectsApi.ChatPart[];
  /** Assistant cards (orders, offers, confirm «تأكيد / إلغاء»…); display only, never sent back. */
  cards?: projectsApi.ChatCard[];
  imageUri?: string;
  /** Client-only bubble (failed send): never sent to the server. */
  isError?: boolean;
}

/** Transcript as the server sees it: error bubbles dropped BEFORE indexing. */
export function sendableTurns(messages: ChatMessage[]): projectsApi.ChatTurn[] {
  return messages
    .filter((m) => !m.isError)
    .map((m) => ({ role: m.role, text: m.text.slice(0, projectsApi.CHAT_TURN_MAX_CHARS) }));
}

export function sendStart(totalTurns: number, memory: ChatMemory): number {
  return Math.min(totalTurns, Math.max(memory.coveredCount, totalTurns - projectsApi.CHAT_MAX_TURNS));
}

export function nextMemory(memory: ChatMemory, sentFrom: number, res: projectsApi.ChatResponse): ChatMemory {
  const summarized = res.summarizedCount ?? 0;
  return {
    conversationId: res.conversationId || memory.conversationId,
    summary: res.summary ?? memory.summary,
    coveredCount: summarized > 0 ? sentFrom + summarized : memory.coveredCount,
    recentProducts: res.recentProducts ?? memory.recentProducts,
  };
}
