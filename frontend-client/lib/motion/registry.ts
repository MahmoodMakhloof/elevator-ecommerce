/**
 * The feature scenes by name: their stage size (known up front, so the page
 * reserves the exact box and nothing shifts when a scene loads) and a lazy
 * loader. Each loader is its own chunk; the engine is shared by all of them
 * and loads with the first one. Nothing here pulls scene code into a page.
 */
import type { Locale, SceneDef } from "./engine";

export type SceneName = "hero" | "tenders" | "market" | "cabin" | "techs" | "bom" | "used" | "ai";

export const SCENE_SIZE: Record<SceneName, [number, number]> = {
  hero: [640, 540],
  tenders: [960, 460],
  market: [560, 440],
  cabin: [560, 440],
  techs: [560, 440],
  bom: [560, 440],
  used: [560, 440],
  ai: [560, 440],
};

/**
 * Scenes with a phone layout (container < 640px): their own stage size. The
 * wrapper reserves it with the matching Tailwind aspect classes (MotionScene).
 */
export const SCENE_COMPACT: Partial<Record<SceneName, [number, number]>> = {
  tenders: [420, 790],
};
export const COMPACT_QUERY = "(max-width: 639px)";

type Factory = (l: Locale, compact?: boolean) => SceneDef;
const LOADERS: Record<SceneName, () => Promise<{ default: Factory }>> = {
  hero: () => import("./scenes/hero"),
  tenders: () => import("./scenes/tenders"),
  market: () => import("./scenes/market"),
  cabin: () => import("./scenes/cabin"),
  techs: () => import("./scenes/techs"),
  bom: () => import("./scenes/bom"),
  used: () => import("./scenes/used"),
  ai: () => import("./scenes/ai"),
};

export async function loadScene(name: SceneName): Promise<{ create: Factory; mount: typeof import("./engine").mountScene }> {
  const [mod, engine] = await Promise.all([LOADERS[name](), import("./engine")]);
  return { create: mod.default, mount: engine.mountScene };
}
