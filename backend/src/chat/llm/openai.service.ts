import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { LlmService, LlmGenerateParams, LlmTurn } from './llm.service';

/**
 * OpenAI-compatible LLM provider.
 *
 * Reads OPENAI_API_KEY from the environment. OPENAI_API_URL defaults to the
 * official OpenAI endpoint; OPENAI_MODEL defaults to gpt-4o-mini.
 * No API keys are hardcoded — a missing key is a fatal configuration error.
 */
@Injectable()
export class OpenAiLlmService extends LlmService {
  private readonly logger = new Logger(OpenAiLlmService.name);
  private readonly apiKey: string;
  private readonly apiUrl: string;
  private readonly model: string;

  constructor(private readonly config: ConfigService) {
    super();

    const apiKey = this.config.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is required');
    }

    this.apiKey = apiKey;
    this.apiUrl =
      this.config.get<string>('OPENAI_API_URL') ||
      'https://api.openai.com/v1/chat/completions';
    this.model = this.config.get<string>('OPENAI_MODEL') || 'gpt-4o-mini';
  }

  async generate(params: LlmGenerateParams): Promise<LlmTurn> {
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
        this.apiUrl,
        {
          model: params.model || this.model,
          messages,
          ...(tools.length > 0 ? { tools } : {}),
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          // A hung upstream call must not block the request indefinitely.
          timeout: 30_000,
        },
      );

      const choice = response.data?.choices?.[0];
      if (!choice) {
        throw new Error('No choices returned from OpenAI completions API');
      }

      const message = choice.message;
      if (message.tool_calls && message.tool_calls.length > 0) {
        return {
          toolCalls: message.tool_calls.map((tc: any) => {
            let args = {};
            try {
              args =
                typeof tc.function.arguments === 'string'
                  ? JSON.parse(tc.function.arguments)
                  : tc.function.arguments;
            } catch (e) {
              this.logger.error(
                `Failed to parse tool arguments: ${tc.function.arguments}`,
                e,
              );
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

      return { text };
    } catch (error) {
      this.logger.error(
        `Error generating completion from OpenAI: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
