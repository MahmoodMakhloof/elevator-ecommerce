import type { CabinOption } from "./types";

/** Catalog photos are swatches; only explicit texture maps are wrapped onto geometry. */
export function materialAppearance(option?: CabinOption) {
  const code = `${option?.code ?? ""} ${option?.name ?? ""}`.toUpperCase();
  let color = "#e0e2df",
    metalness = 0.1,
    roughness = 0.55;
  let texture: string | undefined;
  if (/WOOD|WALNUT/.test(code)) {
    texture = "walnut";
    color = "#ffffff";
    roughness = 0.6;
  } else if (/GRANITE/.test(code)) {
    texture = "granite";
    color = "#ffffff";
    roughness = 0.3;
  } else if (/MARBLE|CARRARA|BOTTICINO/.test(code)) {
    texture = "marble";
    color = /BOTTICINO/.test(code) ? "#e4d2af" : "#ffffff";
    roughness = 0.25;
  } else if (
    /STAINLESS|PVD|STEEL|TELESCOPIC/.test(code) &&
    !/PAINTED/.test(code)
  ) {
    texture = "steel";
    color = /ROSE/.test(code)
      ? "#d9a48a"
      : /GOLD/.test(code)
        ? "#d5b467"
        : "#ffffff";
    metalness = 0.8;
    roughness = /MIRROR/.test(code) ? 0.12 : 0.34;
  } else if (/GLASS/.test(code)) {
    color = "#b9d9dc";
    roughness = 0.1;
  } else if (/PVC|VINYL/.test(code)) color = "#86837c";
  const explicit = option?.specs?.textureUrl;
  return {
    color,
    metalness,
    roughness,
    texture:
      typeof explicit === "string"
        ? explicit
        : texture
          ? `/materials/cabin/${texture}.webp`
          : undefined,
  };
}
