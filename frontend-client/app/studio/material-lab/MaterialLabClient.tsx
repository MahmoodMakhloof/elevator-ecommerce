"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { swatchBackground } from "@/components/studio/panels/OptionSwatchGrid";
import { appearanceOf } from "@/lib/cabin/appearance";
import { useProceduralSwatch } from "@/lib/cabin/materials-gen/browser";
import type { CabinOption } from "@/lib/cabin/types";

/** `spec` is base64url JSON of an option's specs (what the admin editor stores). */
function decode(param: string | null): Record<string, unknown> | null {
  if (!param || param.length > 8000) return null;
  try {
    const b64 = param.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(escape(atob(b64)));
    const value = JSON.parse(json);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Preview one finish exactly as the studio will draw it: a large swatch, the
 * same material tiled 3×3 at its real scale (so a seam or an obvious repeat
 * shows), and its resolved appearance. Opened from the admin option editor.
 */
export default function MaterialLabClient() {
  const params = useSearchParams();
  const specs = useMemo(() => decode(params.get("spec")), [params]);
  const option: CabinOption | null = specs
    ? { id: "lab", groupId: "lab", code: "LAB", name: String(params.get("name") ?? "Preview"), sortOrder: 0, specs }
    : null;
  const look = option ? appearanceOf(option) : null;
  const url = useProceduralSwatch(look?.procedural && !look.texture ? look.procedural : undefined, 512);

  if (!option || !look) {
    return (
      <main className="container mx-auto max-w-3xl px-4 py-16 text-center text-sm text-muted-foreground">
        This link does not describe a material.
      </main>
    );
  }

  const style = swatchBackground(option, url);
  const tile = look.tileMm ?? 1000;

  return (
    <main className="container mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Material lab</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{option.name}</h1>
      </header>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <figure className="space-y-2">
          <div className="aspect-square overflow-hidden rounded-lg border border-border" style={style} />
          <figcaption className="text-xs text-muted-foreground">Swatch</figcaption>
        </figure>
        <figure className="space-y-2">
          <div
            className="aspect-square overflow-hidden rounded-lg border border-border"
            style={{ ...style, backgroundSize: "33.333% 33.333%", backgroundRepeat: "repeat" }}
          />
          <figcaption className="text-xs text-muted-foreground">
            Tiled 3 × 3 — each tile is <bdi dir="ltr">{tile} mm</bdi> in the cabin, so the square above spans{" "}
            <bdi dir="ltr">{(tile * 3) / 1000} m</bdi>.
          </figcaption>
        </figure>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg border border-border bg-card p-4 text-sm sm:grid-cols-4">
        {[
          ["Source", look.texture ? "Uploaded photo" : look.procedural ? `Generated · ${look.procedural.family}` : "Flat colour"],
          ["Category", look.category ?? "—"],
          ["Colour", look.color.toUpperCase()],
          ["Finish", look.finish],
          ["Metalness", look.metalness.toFixed(2)],
          ["Roughness", look.roughness.toFixed(2)],
          ["Ceiling pattern", look.ceilingPattern ? `${look.ceilingPattern.id}${look.ceilingPattern.lit ? " · lit" : ""}` : "—"],
          ["Tags", look.tags?.join(", ") || "—"],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="font-medium text-foreground" dir="ltr">
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
