/** One 3D part of the guide, as tools/guide-models/build.py writes it (public/models/guides/<key>.json). */
export type Vec3 = [number, number, number]

export interface ClipFrame {
  t: number
  /** Move from rest. */
  p?: Vec3
  /** Turn: axis and degrees. */
  a?: Vec3
  d?: number
  /** Stretch (a spring being pressed). */
  s?: Vec3
  /** Lit up: current through it, a lamp on (0..1). */
  g?: number
}

export interface ModelNode {
  /** Where the part goes when the model is taken apart. */
  explode: Vec3
  /** Where its number sits, in the part's own space. */
  anchor: Vec3
  parent?: string
}

/** One camera, and the frame (width / height, 4:3 unless said) it was fitted to. */
export interface Shot {
  pos: Vec3
  target: Vec3
  aspect?: number
  /** Pieces standing between the reader and the subject: left out of this shot. */
  hide?: string[]
}

export interface ModelData {
  /** Millimetres to scene units: how large the grain of a finish is drawn. */
  scale?: number
  camera: Shot & { fov: number }
  /** The camera when taken apart. */
  open?: Shot
  /** Named close-ups. */
  views?: Record<string, Shot>
  min: Vec3
  max: Vec3
  /** Covers that turn to glass to show what is inside. */
  ghost: string[]
  parts: Record<string, ModelNode>
  clips: Record<string, { seconds: number; tracks: Record<string, ClipFrame[]> }>
  v: string
}

/** Spot of a part's number on the pictures, as fractions of width and height. */
export type Spots = Record<string, [number, number]>
