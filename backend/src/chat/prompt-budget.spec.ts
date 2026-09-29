import { SYSTEM_PROMPT, WHATSAPP_PROMPT_ADDENDUM, staticPromptFor } from './chat.service';
import { ELEVATOR_FAULTS_KB } from './knowledge/elevator-faults-kb';
import { MAINTENANCE_GUIDES_KB } from './knowledge/maintenance-guides.generated';
import { PART_KNOWLEDGE_INDEX } from './knowledge/part-knowledge';
import { SUMMARY_BLOCK_TITLE } from './memory/memory-block';

/**
 * Cost guardrail. The static prompt rides (cached) in every single turn, so it
 * must not grow silently. Measured while planning: 6,894 chars before Part B
 * (re-measured 2026-09-29, unchanged); ~11,300 with the policy rules and the
 * 48-line encyclopedia index; +373 for the memory rules (Task 11), +284 on
 * WhatsApp for the formatting rules (Task 12), and +338 for the whole-platform
 * scope (Task 13), so ~12,010 web and ~12,730 WhatsApp once all land. The
 * owner asked for Tasks 11–13, which is the say-so for these ceilings; they
 * leave ~6% headroom. If this fails, trim content — do not raise the ceiling
 * again without the owner's say-so.
 */
const STATIC_PROMPT_BUDGET_CHARS = 12_800;
const WHATSAPP_STATIC_PROMPT_BUDGET_CHARS = 13_600;

describe('prompt budget', () => {
  it('keeps the static web prompt under its character budget', () => {
    expect(SYSTEM_PROMPT.length).toBeLessThanOrEqual(STATIC_PROMPT_BUDGET_CHARS);
  });

  it('keeps the static WhatsApp prompt under its character budget', () => {
    expect(staticPromptFor('whatsapp')).toBe(SYSTEM_PROMPT + WHATSAPP_PROMPT_ADDENDUM);
    expect(staticPromptFor('whatsapp').length).toBeLessThanOrEqual(WHATSAPP_STATIC_PROMPT_BUDGET_CHARS);
  });

  it('orders the static parts: instructions → fault KB → guides index → encyclopedia index', () => {
    const at = (s: string) => SYSTEM_PROMPT.indexOf(s);
    expect(at('ممنوع تخترع')).toBeGreaterThan(-1);
    expect(at('ممنوع تخترع')).toBeLessThan(at(ELEVATOR_FAULTS_KB));
    expect(at(ELEVATOR_FAULTS_KB)).toBeLessThan(at(MAINTENANCE_GUIDES_KB));
    expect(at(MAINTENANCE_GUIDES_KB)).toBeLessThan(at(PART_KNOWLEDGE_INDEX));
  });

  it('contains nothing per-request (no company card, no memory block)', () => {
    for (const channel of ['web', 'whatsapp'] as const) {
      const p = staticPromptFor(channel);
      expect(p).not.toContain('## بطاقة');
      expect(p).not.toContain(SUMMARY_BLOCK_TITLE);
    }
  });
});
