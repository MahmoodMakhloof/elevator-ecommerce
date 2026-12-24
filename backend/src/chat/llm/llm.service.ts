export interface LlmToolCall {
  name: string;
  args: Record<string, any>;
  id?: string;
}

/**
 * What a thinking model (Gemini 3+) returns next to its tool calls. Opaque: it goes back unchanged
 * with those calls, to the same model only — without it the next step is refused (400).
 */
export interface LlmReasoning {
  model: string;
  details: unknown[];
}

export interface LlmMessage {
  role: 'user' | 'model';
  text?: string;
  image?: { mimeType: string; data: string }; // base64 image (vision)
  toolCalls?: LlmToolCall[]; // a model turn that requested tool calls
  reasoning?: LlmReasoning; // from the turn that requested them
  toolResults?: { name: string; id?: string; response: unknown }[];
}

/** One model turn: either it produced text, or it requested tool calls. */
export interface LlmTurn {
  text?: string;
  toolCalls?: LlmToolCall[];
  reasoning?: LlmReasoning;
  /** The chosen model did not answer and the spare one did. */
  spare?: true;
}

export interface LlmGenerateParams {
  system: string;
  history: LlmMessage[];
  tools: { name: string; description: string; parameters: any }[];
  /** Overrides the provider's default model for this one call (the summarizer uses it). */
  model?: string;
  /** Overrides the reply-token cap for this call. */
  maxTokens?: number;
  /** 'none': the tools stay declared (history may hold tool calls) but the model must answer in words. { tool }: it must call that one. */
  toolChoice?: 'auto' | 'none' | { tool: string };
}

export abstract class LlmService {
  abstract generate(params: LlmGenerateParams): Promise<LlmTurn>;
}
