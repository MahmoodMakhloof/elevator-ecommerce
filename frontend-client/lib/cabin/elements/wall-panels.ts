import * as THREE from "three";
import { seamOffsets, type WallPanels, type WallRail } from "../layout-pro";
import { cutSpans, type ElementKit } from "./kit";

export interface WallPanellingInput {
  /** Interior wall length and cabin height (m). */
  lengthM: number;
  heightM: number;
  /** The wall frame runs against the plan's offsets (BACK, RIGHT). */
  flip: boolean;
  /** Top of the skirting (m): seams start above it. */
  skirtM: number;
  /** Door openings on the wall, in frame metres. */
  openings: Array<{ start: number; width: number; height: number }>;
  panels: WallPanels | null | undefined;
  rail: WallRail | null | undefined;
  /** Picking tag shared with the wall ({ wall }). */
  tag: Record<string, unknown>;
}

/** Joint look per style: width and depth (m) and whether it uses the strip finish. */
const JOINT = {
  FLUSH: { width: 0.003, depth: 0.0015, strip: false },
  V_GROOVE: { width: 0.008, depth: 0.003, strip: false },
  STEEL_STRIP: { width: 0.022, depth: 0.005, strip: true },
} as const;

/**
 * A wall's panelisation: the vertical seams between equal panels (broken at
 * door openings — a seam over a doorway only runs above its head) and a
 * horizontal mid-rail (cut at the openings it would cross), both on the
 * inside face. Empty group when the wall has neither.
 */
export function buildWallPanelling(kit: ElementKit, input: WallPanellingInput): THREE.Group {
  const group = new THREE.Group();
  group.name = "v2-wall-panelling";
  const { lengthM: L, heightM: H, openings, tag } = input;

  const p = input.panels;
  if (p) {
    const look = JOINT[p.joint] ?? JOINT.V_GROOVE;
    const mat = look.strip
      ? p.jointOptionId && kit.option(p.jointOptionId)
        ? kit.finish(kit.option(p.jointOptionId), { roughness: 0.3 })
        : kit.trim
      : kit.plain(`joint:${p.joint}`, { color: p.joint === "FLUSH" ? "#4a4f55" : "#1d2024", metalness: 0.2, roughness: 0.8 });
    for (const s of seamOffsets(p, Math.round(L * 1000))) {
      const x = input.flip ? L - s / 1000 : s / 1000;
      // A seam inside a doorway only runs above the door head.
      const door = openings.find((o) => x > o.start - look.width && x < o.start + o.width + look.width);
      const bottom = door ? door.height + 0.04 : input.skirtM;
      if (H - bottom < 0.01) continue;
      kit.fixture(kit.box(group, [look.width, H - bottom, look.depth], [x, (bottom + H) / 2, -look.depth / 2], mat, tag), mat);
    }
  }

  const r = input.rail;
  if (r) {
    const y = r.heightMm / 1000;
    const size = r.sizeMm / 1000;
    const mat = r.optionId && kit.option(r.optionId) ? kit.finish(kit.option(r.optionId), { roughness: 0.35 }) : kit.trim;
    const holes = openings.filter((o) => y - size / 2 < o.height).map((o) => [o.start, o.start + o.width] as [number, number]);
    for (const [a, b] of cutSpans(0, L, holes))
      kit.fixture(kit.box(group, [b - a, size, 0.018], [(a + b) / 2, y, -0.009], mat, tag), mat);
  }
  return group;
}
