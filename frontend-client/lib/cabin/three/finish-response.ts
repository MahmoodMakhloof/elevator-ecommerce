/**
 * How a finish answers the light, on top of its catalogue colour, metalness
 * and roughness: how strongly it mirrors the studio environment, and a small
 * roughness correction so a mirror steel reads as a mirror, brushed steel as
 * satin, polished stone as polished and wood as a matt lacquer. Pure numbers
 * (finish-response.test.ts); Cabin3DView applies them to its materials.
 */

export interface FinishLook {
  finish: string;
  metalness: number;
  roughness: number;
  category?: string;
}

export interface FinishResponse {
  envMapIntensity: number;
  roughness: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function finishResponse(look: FinishLook): FinishResponse {
  const finish = look.finish.toUpperCase();
  const category = (look.category ?? "").toUpperCase();
  const r = clamp(look.roughness, 0, 1);
  const metal = finish === "METAL" || category === "METAL" || look.metalness >= 0.6;
  if (metal) {
    // Mirror stainless and gold: crisp reflections; brushed: a soft satin sheen.
    if (r <= 0.18) return { envMapIntensity: 1.35, roughness: clamp(r * 0.7, 0.03, 0.12) };
    return { envMapIntensity: 1.1, roughness: clamp(r, 0.28, 0.5) };
  }
  if (finish === "GLASS" || category === "GLASS") return { envMapIntensity: 1.6, roughness: clamp(r, 0.02, 0.1) };
  if (finish === "STONE" || category === "STONE") {
    // Polished marble and granite pick up the ceiling light; honed stone stays soft.
    return r <= 0.35 ? { envMapIntensity: 0.95, roughness: clamp(r * 0.8, 0.12, 0.28) } : { envMapIntensity: 0.6, roughness: r };
  }
  if (finish === "WOOD" || category === "WOOD") return { envMapIntensity: 0.55, roughness: clamp(r, 0.42, 0.7) };
  if (category === "FABRIC") return { envMapIntensity: 0.3, roughness: Math.max(r, 0.8) };
  return { envMapIntensity: 0.75, roughness: r };
}
