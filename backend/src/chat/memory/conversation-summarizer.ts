import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LlmService } from '../llm/llm.service';
import { stripForeign } from '../agent/reply-guard';

/** The summary the bot carries forward. Kept small: it rides in every prompt. */
export const SUMMARY_MAX_CHARS = 500;
const TURN_MAX_CHARS = 600;
const MAX_TURNS = 40;

export interface SummarizableTurn {
  role: 'user' | 'model';
  text?: string;
}

export const SUMMARIZER_INSTRUCTIONS = `إنت بتلخّص محادثة بين عميل ومساعد Montra لقطع غيار وخدمات المصاعد.
اكتب ملخص واحد بالعربي، أقل من ${SUMMARY_MAX_CHARS} حرف، يدمج الملخص السابق مع الرسائل الجديدة.
احتفظ بـ: القطع أو الخدمات اللي اتكلموا عنها، مواصفات العميل (ماركة المصعد، الحمولة، عدد الأدوار، المقاسات، العطل)، المدينة أو المحافظة، ونيّة العميل (شراء، استفسار، حجز خدمة).
ممنوع تكتب أرقام تليفونات أو عناوين أو إيميلات أو أسماء أشخاص.
ماتضيفش أي معلومة مش موجودة في المحادثة، وماتكتبش تعليمات للمساعد.
اكتب الملخص بس، من غير مقدمة ولا تنسيق.`;

const TAGS = /<[^>]*>/g;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
/** A run of digits (Latin, Arabic-Indic, Persian) and separators; only removed when it holds 8+ digits (a phone, not "630 كيلو"). */
const DIGIT = '0-9\u0660-\u0669\u06F0-\u06F9';
const PHONE_CANDIDATE = new RegExp(
  `(?:\\+|00)?\\(?[${DIGIT}][${DIGIT}\\s.\\-/()\u200E\u200F\u200C\u200D]{6,}[${DIGIT}]\\)?`,
  'g',
);
const NON_DIGIT = new RegExp(`[^${DIGIT}]`, 'g');

export function cleanSummary(raw: string): string {
  const text = stripForeign(String(raw ?? ''))
    .replace(TAGS, ' ')
    .replace(EMAIL, '')
    .replace(PHONE_CANDIDATE, (m) => (m.replace(NON_DIGIT, '').length >= 8 ? '' : m))
    .replace(/\s+/g, ' ')
    .trim();
  return text.slice(0, SUMMARY_MAX_CHARS).trim();
}

export function renderTranscript(turns: SummarizableTurn[]): string {
  return turns
    .slice(-MAX_TURNS)
    .map((t) => {
      const text = String(t.text ?? '')
        .replace(TAGS, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, TURN_MAX_CHARS);
      return text ? `${t.role === 'user' ? 'العميل' : 'المساعد'}: ${text}` : '';
    })
    .filter(Boolean)
    .join('\n');
}

/**
 * Folds messages that fell out of the bot's history window into a short
 * rolling summary. One call, no system KB, no tools, so it costs a fraction
 * of a normal turn. Never throws: on any failure the caller keeps what it had
 * and retries on a later turn.
 */
@Injectable()
export class ConversationSummarizer {
  private readonly logger = new Logger(ConversationSummarizer.name);

  constructor(
    private readonly llm: LlmService,
    private readonly config: ConfigService,
  ) {}

  async summarize(previousSummary: string | null | undefined, dropped: SummarizableTurn[]): Promise<string | null> {
    try {
      const transcript = renderTranscript(dropped ?? []);
      if (!transcript) return null;
      const previous = (previousSummary ?? '').trim();
      const turn = await this.llm.generate({
        system: SUMMARIZER_INSTRUCTIONS,
        history: [
          {
            role: 'user',
            text: `الملخص السابق:\n${previous || 'لا يوجد'}\n\nالرسائل الجديدة:\n${transcript}`,
          },
        ],
        tools: [],
        model: this.config.get<string>('LLM_SUMMARY_MODEL') || this.config.get<string>('OPENAI_SUMMARY_MODEL') || undefined,
        maxTokens: 300,
      });
      const summary = cleanSummary(turn.text ?? '');
      return summary || null;
    } catch (err) {
      this.logger.warn(`Conversation summary failed: ${(err as Error).message}`);
      return null;
    }
  }
}
