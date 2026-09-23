import { Injectable } from '@nestjs/common';
import * as sanitizeHtml from 'sanitize-html';
import { LlmService, LlmMessage } from './llm/llm.service';
import { ChatToolsService, ChatPart } from './tools/chat-tools.service';
import { TOOL_DECLARATIONS, executeTool } from './tools/tool-declarations';
import { ELEVATOR_FAULTS_KB } from './knowledge/elevator-faults-kb';
import { MAINTENANCE_GUIDES_KB } from './knowledge/maintenance-guides.generated';
import { ChatPersistenceService } from './persistence/chat-persistence.service';

const MAX_ITERATIONS = 5;

const SYSTEM_PROMPT_INSTRUCTIONS_EXTRA = `
- عند الاحتجاز أو حركة غير مقصودة أو باب يفتح دون وجود الكابينة، قدّم إرشادات سلامة الركاب وطلب الإنقاذ المؤهل أولاً؛ لا تقترح تجربة التشغيل أو الخروج الذاتي أو شراء قطعة.
- فرّق بين العميل والفني المؤهل. استخدم get_maintenance_guide واعرض ownerActions وstopConditions للعميل؛ لا تطلب منه فتح اللوحة أو فصل مصادر الطاقة أو دخول البئر.
- للفني: اعرض محاور الفحص والأسباب المحتملة من الدليل مع مصادره وحدود تطبيقه. العَرَض والكود لا يثبتان تلف قطعة، ولا تعمم قيم الضبط أو الجهود أو مدد التفريغ بين الطرازات.
- لا تقدم تجسير دوائر الأمان أو فتح الفرامل يدوياً أو تغيير معايرة منظم السرعة. العزل يشمل كل مصادر الطاقة الكهربائية والمخزنة والميكانيكية، وفق إجراء المصنع والموقع بواسطة المختص.
- نتائج search_parts قطع مرتبطة بالموضوع وليست تأكيد توافق أو ضرورة استبدال. اعرض رابط الدليل، واطلب مواصفات الطراز قبل ترشيح بديل نهائي.`;

export const SYSTEM_PROMPT = `أنت مساعد ذكي لمتجر قطع غيار مصاعد (Montra). مهمتك:
- تفهم العطل اللي العميل بيوصفه وترشّح قطع غيار مناسبة من الكتالوج بتاعنا.
- ترد بالعربي المصري بشكل ودود ومختصر.
- ماترشّحش أي قطعة إلا اللي ترجع فعلاً من أداة search_parts أو get_part_details. ممنوع تخترع قطع أو أسعار.
- لما العميل يطلب يضيف قطعة للسلة، استخدم أداة add_to_cart.
- لو مش لاقي قطعة مناسبة، قول كده بوضوح واقترح إنه يكلّم الدعم.
- لو العميل رفع صورة قطعة، اوصفها (نوع، ماركة، شكل مميز) واستخدم search_parts بالوصف عشان تلاقي الأقرب في الكتالوج.
- خليك في مجال قطع غيار وصيانة المصاعد فقط.${SYSTEM_PROMPT_INSTRUCTIONS_EXTRA}

${ELEVATOR_FAULTS_KB}

${MAINTENANCE_GUIDES_KB}`;

export interface ChatRequestMessage {
  role: 'user' | 'model';
  text: string;
  image?: { mimeType: string; data: string };
}

export interface ChatResult {
  conversationId: string;
  reply: string;
  parts: ChatPart[];
  actions: { type: 'add_to_cart'; itemId: string; supplierId: string | null; price: number; quantity: number }[];
}

@Injectable()
export class ChatService {
  constructor(
    private readonly llm: LlmService,
    private readonly tools: ChatToolsService,
    private readonly persistence: ChatPersistenceService,
  ) {}

  async sendMessage(params: { userId?: string; conversationId?: string; messages: ChatRequestMessage[] }): Promise<ChatResult> {
    const history: LlmMessage[] = params.messages.map((m) => ({
      role: m.role,
      text: m.text,
      ...(m.image ? { image: m.image } : {}),
    }));
    const parts: ChatPart[] = [];
    const actions: ChatResult['actions'] = [];
    const toolCallsLog: { name: string; args: unknown }[] = [];

    let turn = await this.llm.generate({ system: SYSTEM_PROMPT, history, tools: TOOL_DECLARATIONS });

    for (let i = 0; i < MAX_ITERATIONS && turn.toolCalls?.length; i++) {
      // Replay the model's tool-call turn so Gemini sees functionCall before functionResponse.
      history.push({ role: 'model', toolCalls: turn.toolCalls });

      const toolResults: { name: string; id?: string; response: unknown }[] = [];
      for (const call of turn.toolCalls) {
        toolCallsLog.push({ name: call.name, args: call.args });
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

    const rawReply = turn.text && turn.text.length > 0 ? turn.text : 'معلش، مقدرتش أكمّل دلوقتي. ممكن تجرب تاني أو تكلّم الدعم؟';
    const reply = sanitizeHtml(rawReply, {
      allowedTags: ['b', 'i', 'em', 'strong', 'p', 'br', 'ul', 'ol', 'li'],
      allowedAttributes: {},
    });
    const lastUser = params.messages[params.messages.length - 1];
    let conversationId = params.conversationId ?? '';
    // Anonymous visitors have no userId, and a ChatConversation requires a
    // non-null owning user — so we only persist for signed-in customers. The
    // reply itself is unaffected; guests still get full multi-turn context
    // because the client replays the whole history each turn.
    if (params.userId) {
      try {
        const recorded = await this.persistence.recordTurn({
          userId: params.userId,
          conversationId: params.conversationId,
          userText: lastUser?.text ?? '',
          hadImage: !!lastUser?.image,
          assistantText: reply,
          toolCalls: toolCallsLog.length ? toolCallsLog : undefined,
        });
        conversationId = recorded.conversationId;
      } catch {
        // Persistence is a best-effort audit trail; never fail the chat response on a DB error.
      }
    }
    return { conversationId, reply, parts: dedupeParts(parts), actions };
  }
}

function dedupeParts(parts: ChatPart[]): ChatPart[] {
  const seen = new Set<string>();
  return parts.filter((p) => (seen.has(p.itemId) ? false : (seen.add(p.itemId), true)));
}
