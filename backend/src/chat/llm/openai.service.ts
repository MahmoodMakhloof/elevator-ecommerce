import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { LlmService, LlmGenerateParams, LlmTurn } from './llm.service';
import { repeatsItself } from '../agent/reply-guard';
import { LlmConfig, llmHeaders, modelFor, requestParams, resolveLlmConfig, spareModelFor } from './llm-config';

/**
 * OpenAI-compatible LLM provider (OpenRouter, OpenAI or any compatible gateway).
 *
 * Configuration: llm-config.ts — LLM_API_KEY / LLM_API_URL / LLM_MODEL with the
 * older OPENAI_* names as fallbacks. With an OpenRouter key the endpoint and the
 * model have defaults, the OpenRouter attribution headers are sent, and a spare
 * model answers when the chosen one fails, says nothing or is stuck. No API keys are
 * hardcoded — a missing key is a fatal configuration error.
 */
@Injectable()
export class OpenAiLlmService extends LlmService {
  private readonly logger = new Logger(OpenAiLlmService.name);
  private readonly cfg: LlmConfig;

  constructor(private readonly config: ConfigService) {
    super();
    this.cfg = resolveLlmConfig((k) => this.config.get<string>(k));
  }

  async generate(params: LlmGenerateParams): Promise<LlmTurn> {
    const hasImage = params.history.some((m) => !!m.image);
    const model = modelFor(this.cfg, { override: params.model, hasImage });
    try {
      return await this.complete(model, params);
    } catch (error) {
      const spare = spareModelFor(this.cfg, model, error?.response?.status);
      if (!spare) throw error;
      this.logger.error(`LLM model ${model} did not answer: ${spare} takes this call`);
      return { ...(await this.complete(spare, params)), spare: true };
    }
  }

  private async complete(model: string, params: LlmGenerateParams): Promise<LlmTurn> {
    const messages: any[] = [];

    // Add system message if present
    if (params.system) {
      messages.push({
        role: 'system',
        content: params.system,
      });
    }

    // Convert history
    for (const m of params.history) {
      if (m.role === 'model') {
        if (m.toolCalls && m.toolCalls.length > 0) {
          messages.push({
            role: 'assistant',
            content: m.text || null,
            ...(m.reasoning?.model === model ? { reasoning_details: m.reasoning.details } : {}),
            tool_calls: m.toolCalls.map((tc) => ({
              id: tc.id || `call_${Math.random().toString(36).substring(2, 9)}`,
              type: 'function',
              function: {
                name: tc.name,
                arguments:
                  typeof tc.args === 'string' ? tc.args : JSON.stringify(tc.args),
              },
            })),
          });
        } else {
          messages.push({
            role: 'assistant',
            content: m.text || '',
          });
        }
      } else if (m.role === 'user') {
        if (m.toolResults && m.toolResults.length > 0) {
          for (const r of m.toolResults) {
            messages.push({
              role: 'tool',
              tool_call_id: r.id || 'fake-id',
              name: r.name,
              content:
                typeof r.response === 'string'
                  ? r.response
                  : JSON.stringify(r.response),
            });
          }
        } else if (m.image) {
          messages.push({
            role: 'user',
            content: [
              { type: 'text', text: m.text || '' },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${m.image.mimeType};base64,${m.image.data}`,
                },
              },
            ],
          });
        } else {
          messages.push({
            role: 'user',
            content: m.text || '',
          });
        }
      }
    }

    // Format tools
    const tools = params.tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));

    try {
      const response = await axios.post(
        this.cfg.apiUrl,
        {
          model,
          messages,
          ...requestParams(model, params.maxTokens ?? this.cfg.maxTokens),
          ...(tools.length > 0 ? { tools } : {}),
          ...(tools.length > 0 && params.toolChoice
            ? { tool_choice: typeof params.toolChoice === 'object' ? { type: 'function', function: { name: params.toolChoice.tool } } : params.toolChoice }
            : {}),
          // OpenRouter: only route to hosts that honour every parameter sent (tools included).
          ...(tools.length > 0 && this.cfg.provider === 'openrouter' ? { provider: { require_parameters: true } } : {}),
        },
        {
          headers: llmHeaders(this.cfg),
          // A hung upstream call must not block the request indefinitely.
          timeout: this.cfg.timeoutMs,
        },
      );

      const choice = response.data?.choices?.[0];
      if (!choice) {
        throw new Error('No choices returned from the completions API');
      }

      const message = choice.message;
      if (message.tool_calls && message.tool_calls.length > 0) {
        const details = message.reasoning_details;
        return {
          ...(Array.isArray(details) && details.length ? { reasoning: { model, details } } : {}),
          toolCalls: message.tool_calls.map((tc: any) => {
            let args = {};
            try {
              args =
                typeof tc.function.arguments === 'string'
                  ? JSON.parse(tc.function.arguments)
                  : tc.function.arguments;
            } catch (e) {
              // Never log the arguments: they can carry the customer's text.
              this.logger.warn(`Unparseable tool arguments for ${tc.function?.name}`);
            }
            return {
              id: tc.id,
              name: tc.function.name,
              args,
            };
          }),
        };
      }

      let text = message.content || '';
      // Strip <think>...</think> tags if reasoning is present in output
      text = text.replace(/<think>[\s\S]*?<\/think>\s*/g, '');
      // A model that spent its whole cap on thinking says nothing: that is a failed call, not an answer.
      if (!text.trim()) throw new Error(`empty answer (${choice.finish_reason ?? 'no reason'})`);
      if (repeatsItself(text)) throw new Error('the answer repeats itself');

      return { text };
    } catch (error) {
      // Status only: the upstream body can echo the prompt (customer text).
      this.logger.error(`LLM completion failed (${this.cfg.provider}, ${model}): ${error?.response?.status ?? error?.code ?? error?.message}`);
      throw error;
    }
  }
}
