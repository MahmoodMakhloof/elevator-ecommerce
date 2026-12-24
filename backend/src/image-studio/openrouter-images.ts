import { OPENROUTER_REFERER, OPENROUTER_TITLE, isOpenRouter } from '../chat/llm/llm-config';

/**
 * OpenRouter's Image API (POST /api/v1/images): one call, one picture.
 *
 *   IMAGE_MODEL         draws the picture. Default: Meta's Muse Image 2, which redraws from a photo (owner choice 2026-12-24).
 *   IMAGE_CUTOUT_MODEL  removes the background. Muse has no transparent output, so this is its own step.
 *   IMAGE_RESOLUTION    default 1K.
 *   IMAGE_TIMEOUT_MS    per call, default 120000.
 *
 * The key is the assistant's OpenRouter key (LLM_API_KEY); there is nothing else to set up.
 * Both models cost about one US cent per picture and a failed call is not billed.
 * https://openrouter.ai/meta/muse-image-2/llms.txt · https://openrouter.ai/recraft/remove-background/llms.txt
 */
export const IMAGES_URL = 'https://openrouter.ai/api/v1/images';
export const DEFAULT_IMAGE_MODEL = 'meta/muse-image-2';
export const DEFAULT_CUTOUT_MODEL = 'recraft/remove-background';
/** What one finished picture costs with the default models (drawing + background), for the panel. */
export const ESTIMATED_COST_USD = 0.02;

export interface ImageConfig {
  apiKey: string;
  model: string;
  cutoutModel: string;
  resolution: string;
  timeoutMs: number;
}

type Getter = (key: string) => string | undefined | null;
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Null when there is no OpenRouter key to pay with. */
export function resolveImageConfig(get: Getter): ImageConfig | null {
  const apiKey = text(get('LLM_API_KEY')) || text(get('OPENAI_API_KEY'));
  if (!apiKey || !isOpenRouter(apiKey, text(get('LLM_API_URL')) || text(get('OPENAI_API_URL')))) return null;
  const timeout = Number(text(get('IMAGE_TIMEOUT_MS')));
  return {
    apiKey,
    model: text(get('IMAGE_MODEL')) || DEFAULT_IMAGE_MODEL,
    cutoutModel: text(get('IMAGE_CUTOUT_MODEL')) || DEFAULT_CUTOUT_MODEL,
    resolution: text(get('IMAGE_RESOLUTION')) || '1K',
    timeoutMs: Number.isFinite(timeout) && timeout >= 5_000 && timeout <= 300_000 ? timeout : 120_000,
  };
}

/** A failure the admin can act on: `message` is Arabic, `detail` is what the service said. */
export class PictureError extends Error {
  constructor(
    message: string,
    readonly detail: string | null = null,
    /** Trying the same call again may work. */
    readonly retryable = false,
    /** What the service answered; 0 when it is not about an answer. */
    readonly status = 0,
  ) {
    super(message);
  }
}

/** What an answer other than 200 means for the person at the panel. */
const MESSAGES: Record<number, string> = {
  400: 'لم يقبل موديل الصور هذا الطلب. غيّر صورة المصدر أو الملاحظات ثم أعد المحاولة.',
  401: 'مفتاح OpenRouter غير صحيح أو انتهى. حدّث LLM_API_KEY في أسرار GitHub ثم أعد النشر.',
  402: 'رصيد OpenRouter لا يكفي. اشحن الرصيد من openrouter.ai ثم أعد المحاولة.',
  403: 'رفض OpenRouter الطلب: وصل المفتاح إلى حد الصرف، أو أن المحتوى غير مسموح.',
  404: 'موديل الصور غير متاح لحسابك على OpenRouter. راجع إعدادات الخصوصية في حسابك هناك.',
  413: 'صورة المصدر أكبر من المسموح. ارفع صورة أصغر.',
  429: 'الطلبات كثيرة الآن. انتظر دقيقة ثم أعد المحاولة.',
};

export function errorFor(status: number, detail: string | null): PictureError {
  const message = MESSAGES[status] ?? 'لم يرد موديل الصور. أعد المحاولة، ولم تُحسب عليك تكلفة.';
  return new PictureError(message, detail, status === 429 || !MESSAGES[status], status);
}

export type PictureMime = 'image/png' | 'image/jpeg' | 'image/webp';

/** The format from the bytes themselves; null for anything that is not a plain picture. */
export function pictureMime(b: Buffer): PictureMime | null {
  if (b.length < 12) return null;
  if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export const dataUrl = (bytes: Buffer, mime: string): string => `data:${mime};base64,${bytes.toString('base64')}`;

export interface Picture {
  bytes: Buffer;
  mime: PictureMime;
  costUsd: number;
}

interface Call {
  model: string;
  prompt: string;
  /** https or data URLs. */
  references: string[];
  /** Settings a provider may refuse; the call is repeated without them when it does. */
  settings?: Record<string, unknown>;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_ANSWER_BYTES = 40 * 1024 * 1024;

export class OpenRouterImages {
  constructor(
    private readonly cfg: ImageConfig,
    /** Overridable in tests. */
    private readonly fetchImpl: typeof fetch = (input, init) => fetch(input, init),
    private readonly pause: (ms: number) => Promise<unknown> = wait,
  ) {}

  /** The part photographed again in a studio (or drawn from its name when there is no photo). */
  draw(prompt: string, references: string[]): Promise<Picture> {
    return this.call({
      model: this.cfg.model,
      prompt,
      references,
      settings: { aspect_ratio: '1:1', resolution: this.cfg.resolution, output_format: 'png' },
    });
  }

  /** The same picture with its background gone. */
  cutOut(picture: string): Promise<Picture> {
    return this.call({ model: this.cfg.cutoutModel, prompt: 'Remove the background. Keep the whole product.', references: [picture] });
  }

  private async call(call: Call): Promise<Picture> {
    try {
      return await this.once(call);
    } catch (e) {
      if (!(e instanceof PictureError)) throw e;
      if (e.retryable) {
        await this.pause(3_000);
        return this.once(call);
      }
      // A setting this provider does not take: its own defaults are fine.
      if (call.settings && e.status === 400) return this.once({ ...call, settings: undefined });
      throw e;
    }
  }

  private async once({ model, prompt, references, settings }: Call): Promise<Picture> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
    try {
      const res = await this.fetchImpl(IMAGES_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.cfg.apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': OPENROUTER_REFERER,
          'X-Title': OPENROUTER_TITLE,
        },
        body: JSON.stringify({
          model,
          prompt,
          ...(references.length ? { input_references: references.map((url) => ({ type: 'image_url', image_url: { url } })) } : {}),
          ...settings,
        }),
        signal: controller.signal,
      });
      const raw = await res.text();
      let body: any = null;
      try {
        body = JSON.parse(raw);
      } catch {
        // An HTML error page from a proxy in between.
      }
      if (!res.ok || body?.error) {
        const status = res.ok ? Number(body.error.code) || 502 : res.status;
        throw errorFor(status, text(body?.error?.message).slice(0, 300) || null);
      }
      return await this.read(body);
    } catch (e) {
      if (e instanceof PictureError) throw e;
      // No answer at all: a timeout or a dropped connection.
      throw errorFor(504, (e as Error)?.name === 'AbortError' ? 'timeout' : null);
    } finally {
      clearTimeout(timer);
    }
  }

  private async read(body: any): Promise<Picture> {
    const first = body?.data?.[0];
    let bytes: Buffer | null = null;
    if (typeof first?.b64_json === 'string') bytes = Buffer.from(first.b64_json, 'base64');
    else if (typeof first?.url === 'string' && first.url.startsWith('https://')) {
      const res = await this.fetchImpl(first.url);
      if (res.ok) bytes = Buffer.from(await res.arrayBuffer());
    }
    const mime = bytes && bytes.length <= MAX_ANSWER_BYTES ? pictureMime(bytes) : null;
    if (!bytes || !mime) throw new PictureError('لم يرجع الموديل صورة. أعد المحاولة أو غيّر الملاحظات.');
    const cost = Number(body?.usage?.cost);
    return { bytes, mime, costUsd: Number.isFinite(cost) && cost > 0 ? cost : 0 };
  }
}
