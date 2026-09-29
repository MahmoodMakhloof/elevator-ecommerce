import type { ChatResponse, ChatTurn, RecentProduct } from './types'

/** Mirrors the backend ChatMessageDto @ArrayMaxSize(50). */
export const MAX_SENT_TURNS = 50

/**
 * What the widget remembers between turns. The transcript on screen stays
 * complete; `coveredCount` says how many of its leading turns the server's
 * summary already covers, so they are not sent again.
 */
export interface ChatMemory {
  summary: string | null
  coveredCount: number
  recentProducts: RecentProduct[]
}

export const EMPTY_CHAT_MEMORY: ChatMemory = { summary: null, coveredCount: 0, recentProducts: [] }

/** Index in the full transcript where the turns sent this request begin. */
export function sendStart(totalTurns: number, memory: ChatMemory): number {
  return Math.min(totalTurns, Math.max(memory.coveredCount, totalTurns - MAX_SENT_TURNS))
}

export function nextMemory(
  memory: ChatMemory,
  sentFrom: number,
  res: Pick<ChatResponse, 'summary' | 'summarizedCount' | 'recentProducts'>,
): ChatMemory {
  const summarized = res.summarizedCount ?? 0
  return {
    summary: res.summary ?? memory.summary,
    coveredCount: summarized > 0 ? sentFrom + summarized : memory.coveredCount,
    recentProducts: res.recentProducts ?? memory.recentProducts,
  }
}

/**
 * The transcript as the server should see it: client-only error bubbles are
 * dropped BEFORE indexing, so `coveredCount`/`sendStart` always refer to this
 * filtered sequence.
 */
export function sendableTurns(messages: Array<ChatTurn & { isError?: true }>): ChatTurn[] {
  return messages.filter((m) => !m.isError).map((m) => ({ role: m.role, text: m.text }))
}
