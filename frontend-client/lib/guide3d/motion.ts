/** Where the parts are at a moment of a clip, or on the way to being taken apart. Pure maths, no three.js. */
import type { ClipFrame, ModelData, Vec3 } from './types'

const ZERO: Vec3 = [0, 0, 0]
const ONE: Vec3 = [1, 1, 1]
export const smooth = (u: number) => u * u * (3 - 2 * u)
const mix = (a: Vec3, b: Vec3, u: number): Vec3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]

export interface Pose {
  p: Vec3
  axis: Vec3
  deg: number
  s: Vec3
  /** Lit up (current, a lamp): 0..1. */
  g: number
  /** The clip says how bright it is: a lamp without this keeps its own light. */
  lit: boolean
}

export function frameAt(track: ClipFrame[], t: number): Pose {
  let i = 0
  while (i < track.length - 1 && track[i + 1].t <= t) i++
  const a = track[i]
  const b = track[Math.min(i + 1, track.length - 1)]
  const r = b.t === a.t ? 0 : Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)))
  // Close frames trace a path: only a longer step eases in and out.
  const u = b.t - a.t > 0.3 ? smooth(r) : r
  return {
    p: mix(a.p ?? ZERO, b.p ?? ZERO, u),
    axis: a.a ?? b.a ?? [0, 1, 0],
    deg: (a.d ?? 0) * (1 - u) + (b.d ?? 0) * u,
    s: mix(a.s ?? ONE, b.s ?? ONE, u),
    g: (a.g ?? 0) * (1 - u) + (b.g ?? 0) * u,
    lit: a.g !== undefined || b.g !== undefined,
  }
}

/** Every moving part's pose at `t` of a clip. */
export function clipPoses(model: ModelData, clip: string, t: number): Record<string, Pose> {
  const c = model.clips[clip]
  if (!c) return {}
  return Object.fromEntries(Object.entries(c.tracks).map(([k, track]) => [k, frameAt(track, Math.min(t, c.seconds))]))
}

/** The caption in force at `t`: the last one that has started. */
export function stepAt(starts: number[], t: number): number {
  let i = 0
  while (i < starts.length - 1 && starts[i + 1] <= t + 1e-6) i++
  return i
}

/** Vertical field of view that keeps a shot fitted to `fit` (width / height) whole inside a frame of `frame`. */
export function fovFor(base: number, fit: number, frame: number): number {
  if (frame >= fit) return base
  return (2 * Math.atan(Math.tan((base * Math.PI) / 360) * (fit / frame)) * 180) / Math.PI
}

/** The pieces a name stands for: itself, or every piece that starts with it (`door` → door_1, door_2l …). */
export const nodesOf = (keys: Iterable<string>, name: string): string[] => {
  const all = [...keys]
  return all.includes(name) ? [name] : all.filter((k) => k.split('_')[0] === name)
}
