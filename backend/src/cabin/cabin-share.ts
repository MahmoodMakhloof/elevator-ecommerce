import { randomBytes } from 'crypto';

/** 128 bits, url-safe. Unguessable, so a share link is its own authorisation. */
export function newShareToken(): string {
  return randomBytes(16).toString('base64url');
}

export interface SharedDesignView {
  name: string | null;
  elevatorType: string;
  ratedLoadKg: number | null;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: unknown;
  copPlacement: unknown;
  layout: unknown;
  modelId: string | null;
  optionIds: string[];
  updatedAt: Date;
}

/** Everything needed to redraw the cabin, and nothing about who drew it or what it costs. */
export function toSharedDesignView(d: any): SharedDesignView {
  return {
    name: d.name ?? null,
    elevatorType: d.elevatorType ?? 'PASSENGER',
    ratedLoadKg: d.ratedLoadKg ?? null,
    widthMm: d.widthMm,
    depthMm: d.depthMm,
    heightMm: d.heightMm,
    doorPlacements: d.doorPlacements ?? [],
    copPlacement: d.copPlacement ?? null,
    layout: d.layout ?? null,
    modelId: d.modelId ?? null,
    optionIds: (d.selections ?? []).map((s: { optionId: string }) => s.optionId),
    updatedAt: d.updatedAt,
  };
}
