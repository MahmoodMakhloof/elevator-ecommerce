/**
 * A part as the model reads it: without its picture and address (the cards under the answer carry them), and in
 * words where the number misleads. Nearly every part is sold by quotes from traders, and «price 0, inStock false»
 * made the model tell customers it was out of stock (2026-12-24). Pure (spec: part-view.spec.ts).
 */
import type { ChatPart } from '../tools/chat-tools.service';

export const BY_QUOTE = 'في الكتالوج، وسعرها بعرض سعر من التجار';

type Found = ChatPart & { leadTimeDays?: number };
const isPart = (v: unknown): v is Found => !!v && typeof v === 'object' && 'itemId' in v && 'inStock' in v;

function view(part: Found): Record<string, unknown> {
  const out: Record<string, unknown> = { ...part };
  delete out.image;
  delete out.slug;
  // 999 stands for «no supplier has said».
  if (!(part.price > 0) || (part.leadTimeDays ?? 0) >= 999) delete out.leadTimeDays;
  if (!(part.price > 0)) {
    out.price = BY_QUOTE;
    delete out.inStock;
  }
  return out;
}

/** What a tool returned, with its parts as above; anything else is untouched. */
export const forModel = (found: unknown): unknown => (Array.isArray(found) ? found.map((v) => (isPart(v) ? view(v) : v)) : isPart(found) ? view(found) : found);
