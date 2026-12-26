/**
 * What the app and the 3D page say to each other. The model itself is the website's /guides/3d/<key>, shown in a
 * WebView; every list, caption and question round it is native. The page's half is
 * frontend-client/components/guides/stage/app-stage.ts: keep both in step.
 */
import type { Show } from '../content/lesson-types';

export interface Pin {
  key: string;
  label: string;
  n: number;
}

export type StageOrder =
  | { do: 'show'; show?: Show }
  | { do: 'pick'; key: string | null }
  | { do: 'toggle' }
  | { do: 'step'; i: number }
  | { do: 'visit'; place: string | null; nodes?: string[] | null }
  | { do: 'spread'; open: boolean }
  | { do: 'reset' }
  | { do: 'pins'; pins: Pin[] }
  | { do: 'places'; on: boolean }
  /** Every drag is the model's (full screen), or only the sideways ones, inside a list that scrolls. */
  | { do: 'free'; on: boolean };

/** The movement on show: which clip, which caption is in force, running or held. */
export interface Run {
  clip: string;
  step: number;
  on: boolean;
}

export interface StageReport {
  ready?: boolean;
  /** No 3D on this phone: the page keeps to its pictures. */
  off?: boolean;
  picked?: string | null;
  open?: boolean;
  view?: string | null;
  run?: Run | null;
  /** On the lift: the piece tapped, or null beside it. */
  tapped?: string | null;
  /** On the lift: the named place tapped. */
  place?: string;
}

export const orderScript = (o: StageOrder): string => `window.__montraStage&&window.__montraStage(${JSON.stringify(o).replace(/</g, '\\u003c')});true;`;

const text = (v: unknown): v is string => typeof v === 'string' && v.length < 80;

/** Reads a message of the page; null for anything that is not one. */
export function readReport(data: unknown): StageReport | null {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(String(data)) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!m || m.source !== 'montra-stage') return null;
  const r: StageReport = {};
  if (typeof m.ready === 'boolean') r.ready = m.ready;
  if (typeof m.off === 'boolean') r.off = m.off;
  if (typeof m.open === 'boolean') r.open = m.open;
  if (m.picked === null || text(m.picked)) r.picked = m.picked;
  if (m.view === null || text(m.view)) r.view = m.view;
  if (m.tapped === null || text(m.tapped)) r.tapped = m.tapped;
  if (text(m.place)) r.place = m.place;
  if (m.run === null) r.run = null;
  else if (m.run && typeof m.run === 'object') {
    const { clip, step, on } = m.run as Record<string, unknown>;
    if (text(clip) && typeof step === 'number') r.run = { clip, step, on: on === true };
  }
  return r;
}
