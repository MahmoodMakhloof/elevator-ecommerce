"use client";

/**
 * Render quality tiers. A GPU gets everything: relief maps, the real mirror,
 * shadowed supersampled photos, realistic thumbnails. A CPU rasteriser
 * (SwiftShader, llvmpipe — no GPU, or a blocklisted one) gets the plain studio
 * the site always had: each extra shader variant there costs whole seconds of
 * a frozen page.
 *
 * Developer override, to check the full path on a GPU-less machine:
 * localStorage "montra-quality" = "full".
 */

export function forceFullQuality(): boolean {
  try {
    return window.localStorage.getItem("montra-quality") === "full";
  } catch {
    return false;
  }
}

/** A CPU rasteriser rather than a GPU. */
export function softwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    return /swiftshader|llvmpipe|softpipe|software/i.test(name);
  } catch {
    return false;
  }
}

/** Whether a renderer should take the lite path. */
export function liteRendering(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  return softwareGl(gl) && !forceFullQuality();
}
