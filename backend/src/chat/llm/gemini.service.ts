import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { LlmService, LlmGenerateParams, LlmTurn, LlmMessage } from './llm.service';

@Injectable()
export class GeminiService extends LlmService {
  private readonly ai: GoogleGenAI;
  private readonly model: string;

  constructor(private readonly config: ConfigService) {
    super();
    this.ai = new GoogleGenAI({ apiKey: this.config.get<string>('GEMINI_API_KEY') });
    this.model = this.config.get<string>('GEMINI_MODEL') || 'gemini-2.5-flash';
  }

  async generate(params: LlmGenerateParams): Promise<LlmTurn> {
    const contents = params.history.map((m) => this.toContent(m));
    const result: any = await this.ai.models.generateContent({
      model: this.model,
      contents,
      config: {
        systemInstruction: params.system,
        tools: params.tools.length
          ? [{ functionDeclarations: params.tools as any }]
          : undefined,
      },
    });

    const functionCalls = result.functionCalls;
    if (Array.isArray(functionCalls) && functionCalls.length > 0) {
      return {
        toolCalls: functionCalls.map((c: any) => ({ name: c.name, args: c.args ?? {}, id: c.id })),
      };
    }
    return { text: result.text ?? '' };
  }

  private toContent(m: LlmMessage): any {
    if (m.toolCalls?.length) {
      return {
        role: 'model',
        parts: m.toolCalls.map((tc) => ({
          functionCall: { name: tc.name, args: tc.args, ...(tc.id ? { id: tc.id } : {}) },
        })),
      };
    }
    if (m.toolResults?.length) {
      return {
        role: 'user',
        parts: m.toolResults.map((r) => ({
          functionResponse: { name: r.name, ...(r.id ? { id: r.id } : {}), response: { result: r.response } },
        })),
      };
    }
    const parts: any[] = [];
    if (m.image) {
      parts.push({ inlineData: { mimeType: m.image.mimeType, data: m.image.data } });
    }
    if (m.text) {
      parts.push({ text: m.text });
    }
    if (parts.length === 0) {
      parts.push({ text: '' });
    }
    return { role: m.role, parts };
  }
}
