/** Turns a ready draft into POST /market/requests (photos already uploaded; voice uploaded here). */

import { isApiError, marketApi, uploadRequestVoice, type CreatePartRequestInput, type PartRequestSpecs, type RequestLineInput } from '@montra/core';
import type { RequestDraft } from './draft';

export class VoiceUploadError extends Error {}

export function effectiveTitle(d: RequestDraft, autoTitle: string): string {
  // A catalog-linked request is named by the catalog (locked).
  if (d.catalog) return d.catalog.name.trim().slice(0, 200);
  const title = d.title.trim();
  if (title.length >= 2) return title;
  // Camera-first: a photo or a voice note says more than a typed name, so do not force typing.
  return d.photos.length || d.voiceUri ? autoTitle : title;
}

function specsOf(d: RequestDraft): PartRequestSpecs | undefined {
  const hp = Number(d.horsepower);
  const specs: PartRequestSpecs = {
    ...(Number.isFinite(hp) && hp > 0 && hp <= 1000 ? { horsepower: hp } : {}),
    ...(d.speed.trim() ? { speed: d.speed.trim().slice(0, 40) } : {}),
    ...(d.agentOnly ? { agentOnly: true } : {}),
    // «مع التركيب» is no longer asked (owner 2026-12-06: installation is a technician request);
    // an old saved draft with it set is not sent either.
  };
  return Object.keys(specs).length ? specs : undefined;
}

/**
 * With extra items the request goes out as lines: the main item (title,
 * brand, quantity, category) first, then the named extra items. Without
 * them it stays a single-part request, as before.
 */
export function requestLinesOf(d: RequestDraft, autoTitle: string): RequestLineInput[] | undefined {
  // A catalog-linked request is one catalog part; more parts go through the cart's batch request.
  if (d.catalog) return undefined;
  const extra = (d.lines ?? []).filter((l) => l.name.trim());
  if (!extra.length) return undefined;
  return [
    {
      kind: 'PART',
      name: effectiveTitle(d, autoTitle) || autoTitle,
      quantity: d.quantity > 0 ? d.quantity : 1,
      ...(d.brand.trim() ? { brand: d.brand.trim() } : {}),
      ...(d.categoryId ? { categoryId: d.categoryId } : {}),
    },
    ...extra.map((l) => ({
      kind: l.kind,
      name: l.name.trim().slice(0, 200),
      quantity: Math.max(1, Math.min(100000, Math.round(l.quantity) || 1)),
      ...(l.notes.trim() ? { notes: l.notes.trim().slice(0, 1000) } : {}),
    })),
  ];
}

export async function submitRequest(d: RequestDraft, autoTitle: string) {
  let voiceNoteUrl: string | undefined;
  if (d.voiceUri) {
    try {
      voiceNoteUrl = await uploadRequestVoice(d.voiceUri);
    } catch {
      throw new VoiceUploadError('voice');
    }
  }
  const images = d.photos.map((p) => p.url).filter((u): u is string => !!u);
  const lines = requestLinesOf(d, autoTitle);
  // API v2: with photos or a voice note (and no lines) the title may be left out; the
  // server stores a neutral MSA title. An older API answers 400 → resend with ours.
  const untitled = !d.catalog && !lines && d.title.trim().length < 2 && (images.length > 0 || !!voiceNoteUrl);
  const catalog = d.catalog;
  const note = d.note?.trim() ?? '';
  if (catalog) {
    // v11: the server takes the title, description, category and catalog photos from the
    // catalog item; `images` are the customer's extra photos, the note goes in `customerNote`.
    return marketApi.createRequest({
      storeItemId: catalog.storeItemId,
      title: effectiveTitle(d, autoTitle),
      ...(note ? { customerNote: note.slice(0, 2000) } : {}),
      images: images.length ? images : undefined,
      voiceNoteUrl,
      categoryId: catalog.categoryId || undefined,
      brand: catalog.brand || undefined,
      specs: specsOf(d),
      quantity: d.quantity > 0 ? d.quantity : 1,
      countryCode: d.countryCode,
      regionId: d.regionId || undefined,
      city: d.city.trim() || undefined,
      ...(d.files?.length ? { attachments: d.files.map((f) => f.url) } : {}),
      ...(d.acceptUsed ? { acceptUsed: true } : {}),
    });
  }
  const input: CreatePartRequestInput = {
    ...(lines ? { lines } : {}),
    ...(d.files?.length ? { attachments: d.files.map((f) => f.url) } : {}),
    ...(untitled ? {} : { title: effectiveTitle(d, autoTitle) }),
    description: d.description.trim() || undefined,
    images: images.length ? images : undefined,
    voiceNoteUrl,
    categoryId: d.categoryId || undefined,
    brand: d.brand.trim() || undefined,
    specs: specsOf(d),
    quantity: d.quantity > 0 ? d.quantity : 1,
    countryCode: d.countryCode,
    regionId: d.regionId || undefined,
    city: d.city.trim() || undefined,
    ...(d.acceptUsed ? { acceptUsed: true } : {}),
  };
  try {
    return await marketApi.createRequest(input);
  } catch (err) {
    if (untitled && isApiError(err) && err.status === 400 && isTitleValidation(err.body, err.message)) {
      return marketApi.createRequest({ ...input, title: autoTitle });
    }
    throw err;
  }
}

/**
 * Is a 400 about the missing title (an older API's class-validator answer, e.g.
 * `{ message: ['title must be longer than or equal to 2 characters'] }`)? Any other
 * validation error must surface as is, not be retried with our title.
 */
export function isTitleValidation(body: unknown, fallback?: string): boolean {
  const raw = body && typeof body === 'object' ? (body as { message?: unknown }).message : undefined;
  const messages = (Array.isArray(raw) ? raw : [raw ?? fallback]).filter((m): m is string => typeof m === 'string');
  return messages.length > 0 && messages.every((m) => /\btitle\b/i.test(m));
}
