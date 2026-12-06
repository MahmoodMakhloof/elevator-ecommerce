export interface LlmToolCall {
  name: string;
  args: Record<string, any>;
  id?: string;
}

export interface LlmMessage {
  role: 'user' | 'model';
  text?: string;
  image?: { mimeType: string; data: string }; // base64 image (vision)
  toolCalls?: LlmToolCall[]; // a model turn that requested tool calls
  toolResults?: { name: string; id?: string; response: unknown }[];
}

/** One model turn: either it produced text, or it requested tool calls. */
export interface LlmTurn {
  text?: string;
  toolCalls?: LlmToolCall[];
}

export interface LlmGenerateParams {
  system: string;
  history: LlmMessage[];
  tools: { name: string; description: string; parameters: any }[];
  /** Overrides the provider's default model for this one call (the summarizer uses it). */
  model?: string;
  /** Overrides the reply-token cap for this call. */
  maxTokens?: number;
  /** 'none': the tools stay declared (history may hold tool calls) but the model must answer in words. */
  toolChoice?: 'auto' | 'none';
}

export abstract class LlmService {
  abstract generate(params: LlmGenerateParams): Promise<LlmTurn>;
}
