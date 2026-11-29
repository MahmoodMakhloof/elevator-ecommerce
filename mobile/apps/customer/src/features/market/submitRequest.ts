/** Turns a ready draft into POST /market/requests (photos already uploaded; voice uploaded here). */

import { marketApi, uploadVoice, type CreatePartRequestInput, type PartRequestSpecs } from '@montra/core';
import type { RequestDraft } from './draft';

export class VoiceUploadError extends Error {}

export function effectiveTitle(d: RequestDraft, autoTitle: string): string {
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
    ...(d.withInstallation ? { withInstallation: true } : {}),
  };
  return Object.keys(specs).length ? specs : undefined;
}

export async function submitRequest(d: RequestDraft, autoTitle: string) {
  let voiceNoteUrl: string | undefined;
  if (d.voiceUri) {
    try {
      voiceNoteUrl = await uploadVoice(d.voiceUri);
    } catch {
      throw new VoiceUploadError('voice');
    }
  }
  const images = d.photos.map((p) => p.url).filter((u): u is string => !!u);
  const input: CreatePartRequestInput = {
    title: effectiveTitle(d, autoTitle),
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
  };
  return marketApi.createRequest(input);
}
