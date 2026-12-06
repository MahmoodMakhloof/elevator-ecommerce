import { createHash } from 'crypto';

/**
 * Audit line for every assistant tool call and pending-action decision.
 * No PII: a short one-way hash of the user id, the tool, its risk, the
 * outcome code and the duration. Never arguments or results (they can carry
 * names, phones, addresses or the customer's own words).
 */
export interface ToolAuditEntry {
  event: 'tool' | 'action.prepared' | 'action.confirmed' | 'action.cancelled' | 'action.refused';
  tool: string;
  risk?: string;
  userId: string;
  role?: string;
  outcome: string;
  ms?: number;
}

export const userTag = (userId: string): string => createHash('sha256').update(`chat-audit:${userId}`).digest('hex').slice(0, 12);

export function auditLine(e: ToolAuditEntry): string {
  const parts = [`chat.${e.event}`, `tool=${e.tool}`, `user=${userTag(e.userId)}`, `outcome=${e.outcome}`];
  if (e.risk) parts.push(`risk=${e.risk}`);
  if (e.role) parts.push(`role=${e.role}`);
  if (typeof e.ms === 'number') parts.push(`ms=${Math.round(e.ms)}`);
  return parts.join(' ');
}
