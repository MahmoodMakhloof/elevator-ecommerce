/**
 * What «مساعد مونترا» learns (owner request 2026-12-19: «يبقى فيه ذاكرة… بعد فترة
 * يبقى خبير»), kept safe:
 *
 *   - FACT: something the assistant noticed in a conversation (what customers call
 *     a part, what a load usually needs, a recurring question). It is stored
 *     PENDING; only facts an admin APPROVED reach the assistant's prompt, so a
 *     customer cannot teach it a wrong price or an instruction.
 *   - MISSED_SEARCH: a catalogue search that found nothing, counted in `hits`, so
 *     the team sees what to add to the catalogue.
 *
 * Writing never fails a chat turn: every method swallows its own errors.
 */
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizeSearchText } from '../../common/arabic-search.util';

export type NoteKind = 'FACT' | 'MISSED_SEARCH';
export type NoteStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export const NOTE_LIMITS = {
  maxText: 400,
  /** Pending facts kept before new proposals are ignored (an admin must catch up). */
  maxPending: 300,
  /** Characters of approved facts added to the prompt. */
  promptChars: 2_500,
  cacheMs: 5 * 60_000,
} as const;

export function noteKey(text: string): string {
  return normalizeSearchText(text).slice(0, 191);
}

/** The approved facts as one prompt block, newest first, within the budget. */
export function factsBlock(facts: string[], max: number = NOTE_LIMITS.promptChars): string {
  if (!facts.length) return '';
  const lines: string[] = [];
  let used = 0;
  for (const f of facts) {
    const line = `- ${f.replace(/\s+/g, ' ').trim()}`;
    if (used + line.length + 1 > max) break;
    lines.push(line);
    used += line.length + 1;
  }
  return lines.length ? `## خبرة مونترا (معلومات راجعها فريق مونترا)\n${lines.join('\n')}` : '';
}

@Injectable()
export class AssistantNotesService {
  private readonly logger = new Logger(AssistantNotesService.name);
  private cache: { at: number; block: string } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  private get notes(): any {
    return (this.prisma as any).assistantNote;
  }

  async recordMissedSearch(query: string): Promise<void> {
    const text = (query || '').trim().slice(0, NOTE_LIMITS.maxText);
    const key = noteKey(text);
    if (!key) return;
    try {
      await this.notes.upsert({
        where: { kind_key: { kind: 'MISSED_SEARCH', key } },
        create: { kind: 'MISSED_SEARCH', text, key },
        update: { hits: { increment: 1 } },
      });
    } catch (e) {
      this.logger.warn(`missed search not recorded: ${(e as Error).message}`);
    }
  }

  /** A fact the assistant proposes; it waits for an admin. */
  async proposeFact(raw: unknown): Promise<{ ok: boolean; code?: string }> {
    const text = typeof raw === 'string' ? raw.trim().slice(0, NOTE_LIMITS.maxText) : '';
    const key = noteKey(text);
    if (text.length < 8 || !key) return { ok: false, code: 'TOO_SHORT' };
    try {
      const pending = await this.notes.count({ where: { kind: 'FACT', status: 'PENDING' } });
      if (pending >= NOTE_LIMITS.maxPending) return { ok: false, code: 'QUEUE_FULL' };
      await this.notes.upsert({
        where: { kind_key: { kind: 'FACT', key } },
        create: { kind: 'FACT', text, key },
        update: { hits: { increment: 1 } },
      });
      return { ok: true };
    } catch (e) {
      this.logger.warn(`fact not recorded: ${(e as Error).message}`);
      return { ok: false, code: 'ERROR' };
    }
  }

  /** The approved facts block for the prompt (cached a few minutes). */
  async promptBlock(): Promise<string> {
    if (this.cache && Date.now() - this.cache.at < NOTE_LIMITS.cacheMs) return this.cache.block;
    try {
      const rows: { text: string }[] = await this.notes.findMany({
        where: { kind: 'FACT', status: 'APPROVED' },
        orderBy: { updatedAt: 'desc' },
        take: 80,
        select: { text: true },
      });
      const block = factsBlock(rows.map((r) => r.text));
      this.cache = { at: Date.now(), block };
      return block;
    } catch {
      return this.cache?.block ?? '';
    }
  }

  // ─── admin ───────────────────────────────────────────────────────────────

  async list(q: { kind?: string; status?: string; page?: number; limit?: number }) {
    const kind = q.kind === 'MISSED_SEARCH' ? 'MISSED_SEARCH' : 'FACT';
    const status = ['PENDING', 'APPROVED', 'REJECTED'].includes(String(q.status)) ? String(q.status) : undefined;
    const limit = Math.min(Math.max(Number(q.limit) || 50, 1), 200);
    const page = Math.max(Number(q.page) || 1, 1);
    const where = { kind, ...(status ? { status } : {}) };
    const [items, total] = await Promise.all([
      this.notes.findMany({
        where,
        orderBy: kind === 'MISSED_SEARCH' ? [{ hits: 'desc' }, { updatedAt: 'desc' }] : [{ updatedAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.notes.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  /** Approve, reject or reword a note. An admin may also add a fact directly (create). */
  async update(id: string, body: { status?: unknown; text?: unknown }) {
    const data: Record<string, unknown> = {};
    if (typeof body.status === 'string' && ['PENDING', 'APPROVED', 'REJECTED'].includes(body.status)) data.status = body.status;
    if (typeof body.text === 'string' && body.text.trim().length >= 3) {
      data.text = body.text.trim().slice(0, NOTE_LIMITS.maxText);
    }
    const row = await this.notes.update({ where: { id }, data });
    this.cache = null;
    return row;
  }

  async createApproved(text: unknown) {
    const t = typeof text === 'string' ? text.trim().slice(0, NOTE_LIMITS.maxText) : '';
    const key = noteKey(t);
    if (t.length < 3 || !key) return { ok: false, code: 'TOO_SHORT' };
    const row = await this.notes.upsert({
      where: { kind_key: { kind: 'FACT', key } },
      create: { kind: 'FACT', text: t, key, status: 'APPROVED' },
      update: { text: t, status: 'APPROVED' },
    });
    this.cache = null;
    return row;
  }
}
