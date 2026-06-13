import { Injectable } from '@nestjs/common';
import { LlmService, LlmMessage } from './llm/llm.service';
import { ChatToolsService, ChatPart } from './tools/chat-tools.service';
import { TOOL_DECLARATIONS, executeTool } from './tools/tool-declarations';
import { ELEVATOR_FAULTS_KB } from './knowledge/elevator-faults-kb';

const MAX_ITERATIONS = 5;

const SYSTEM_PROMPT = `أنت مساعد ذكي لمتجر قطع غيار مصاعد (Montra). مهمتك:
- تفهم العطل اللي العميل بيوصفه وترشّح قطع غيار مناسبة من الكتالوج بتاعنا.
- ترد بالعربي المصري بشكل ودود ومختصر.
- ماترشّحش أي قطعة إلا اللي ترجع فعلاً من أداة search_parts أو get_part_details. ممنوع تخترع قطع أو أسعار.
- لما العميل يطلب يضيف قطعة للسلة، استخدم أداة add_to_cart.
- لو مش لاقي قطعة مناسبة، قول كده بوضوح واقترح إنه يكلّم الدعم.
- لو العميل رفع صورة قطعة، اوصفها (نوع، ماركة، شكل مميز) واستخدم search_parts بالوصف عشان تلاقي الأقرب في الكتالوج.
- خليك في مجال قطع غيار المصاعد فقط.

${ELEVATOR_FAULTS_KB}`;

export interface ChatRequestMessage {
  role: 'user' | 'model';
  text: string;
  image?: { mimeType: string; data: string };
}

export interface ChatResult {
  reply: string;
  parts: ChatPart[];
  actions: { type: 'add_to_cart'; itemId: string; supplierId: string | null; price: number; quantity: number }[];
}

@Injectable()
export class ChatService {
  constructor(
    private readonly llm: LlmService,
    private readonly tools: ChatToolsService,
  ) {}

  async sendMessage(params: { userId: string; messages: ChatRequestMessage[] }): Promise<ChatResult> {
    const history: LlmMessage[] = params.messages.map((m) => ({
      role: m.role,
      text: m.text,
      ...(m.image ? { image: m.image } : {}),
    }));
    const parts: ChatPart[] = [];
    const actions: ChatResult['actions'] = [];

    let turn = await this.llm.generate({ system: SYSTEM_PROMPT, history, tools: TOOL_DECLARATIONS });

    for (let i = 0; i < MAX_ITERATIONS && turn.toolCalls?.length; i++) {
      // Replay the model's tool-call turn so Gemini sees functionCall before functionResponse.
      history.push({ role: 'model', toolCalls: turn.toolCalls });

      const toolResults: { name: string; id?: string; response: unknown }[] = [];
      for (const call of turn.toolCalls) {
        const response = await executeTool(this.tools, call.name, call.args);
        toolResults.push({ name: call.name, id: call.id, response });

        if (call.name === 'search_parts' && Array.isArray(response)) {
          parts.push(...(response as ChatPart[]));
        }
        if (call.name === 'get_part_details' && response && typeof response === 'object') {
          const detail = response as ChatPart;
          if (detail.itemId) parts.push(detail);
        }
        if (call.name === 'add_to_cart') {
          const r = response as { ok: boolean; action?: ChatResult['actions'][number] };
          if (r.ok && r.action) actions.push(r.action);
        }
      }
      history.push({ role: 'user', toolResults });
      turn = await this.llm.generate({ system: SYSTEM_PROMPT, history, tools: TOOL_DECLARATIONS });
    }

    return {
      reply: turn.text && turn.text.length > 0 ? turn.text : 'معلش، مقدرتش أكمّل دلوقتي. ممكن تجرب تاني أو تكلّم الدعم؟',
      parts: dedupeParts(parts),
      actions,
    };
  }
}

function dedupeParts(parts: ChatPart[]): ChatPart[] {
  const seen = new Set<string>();
  return parts.filter((p) => (seen.has(p.itemId) ? false : (seen.add(p.itemId), true)));
}
