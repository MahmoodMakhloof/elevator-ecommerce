"use client";

import * as React from "react";
import { DoorClosed } from "lucide-react";

import { InfoList, InfoRow, Section } from "@/components/portal";
import { interpolate, useI18n } from "@/lib/i18n";
import type { CabinBuildLayout, CabinOptionRef, CabinOrderDetail } from "@/lib/types";
import { formatNumber } from "@/lib/utils";
import { featurePanelsOf, hasProDetails, ledEdgeKeys, mirrorsOf, optionName, wallProSpecs } from "@/lib/cabin-build-spec";

/**
 * Design control v2 on the build spec (inside the Build spec section): wall
 * panels and mid-rails, corner trims, every feature panel and mirror with the
 * mirrors' style, the handrail's style, the ceiling's lights / frame / drop,
 * the floor's border / pattern / sill and the car door's details. Nothing for
 * an order that sets none of them.
 */
export function ProBuildSpec({
  layout,
  dimensions,
}: {
  layout: CabinBuildLayout;
  dimensions: { widthMm: number; depthMm: number; heightMm: number } | null | undefined;
}) {
  const { t, locale } = useI18n();
  const p = t.cabin.buildSpecPro;
  const b = t.cabin.buildSpec;
  if (!hasProDetails(layout)) return null;
  const n = (v: number) => formatNumber(v, locale);
  const wallLabel = (wall: string) => (t.cabin.walls as Record<string, string>)[wall] ?? wall;
  const name = (ref: CabinOptionRef | null, fallback: string) => (ref ? (optionName(ref, locale) ?? b.unknownFinish) : fallback);
  const sep = locale === "ar" ? "، " : ", ";
  const walls = wallProSpecs(layout);
  const panels = featurePanelsOf(layout);
  const mirrors = mirrorsOf(layout);
  const { mirrorStyle: ms, handrailStyle: hs, ceiling: c, floor: f, carDoor: d, corners } = layout;
  /** A wall's interior length (front / back run across the width, the sides along the depth). */
  const lengthOf = (wall: string) => (wall === "FRONT" || wall === "BACK" ? (dimensions?.widthMm ?? 0) : (dimensions?.depthMm ?? 0));

  return (
    <div className="flex flex-col gap-2" data-build-spec-pro>
      <h3 className="text-sm font-semibold text-foreground">{p.title}</h3>
      <InfoList className="rounded border border-border px-3">
        {walls.length ? (
          <InfoRow
            label={p.walls}
            stacked
            value={
              <span className="flex flex-col gap-0.5">
                {walls.map((w) => (
                  <React.Fragment key={w.wall}>
                    {w.panels ? (
                      <span>
                        {interpolate(p.panels, {
                          wall: wallLabel(w.wall),
                          count: n(w.panels.count),
                          width: n(Math.round(lengthOf(w.wall) / Math.max(1, w.panels.count))),
                          joint: p.joints[w.panels.joint] ?? w.panels.joint,
                        })}
                        {w.panels.joint === "STEEL_STRIP" ? ` · ${interpolate(p.jointFinish, { finish: name(w.panels.jointFinish, p.steel) })}` : ""}
                      </span>
                    ) : null}
                    {w.rail ? (
                      <span>
                        {interpolate(p.rail, {
                          wall: wallLabel(w.wall),
                          height: n(w.rail.heightMm),
                          size: n(w.rail.sizeMm),
                          finish: name(w.rail.finish, p.steel),
                        })}
                      </span>
                    ) : null}
                  </React.Fragment>
                ))}
              </span>
            }
          />
        ) : null}
        {corners && corners.profile !== "SQUARE" ? (
          <InfoRow label={p.corners} value={`${p.cornerProfiles[corners.profile] ?? corners.profile} — ${name(corners.finish, p.steel)}`} />
        ) : null}
        {panels.length > 1 || panels.some((x) => x.heightMm != null || x.ledEdges.top || x.ledEdges.bottom) ? (
          <InfoRow
            label={p.featurePanels}
            stacked
            value={
              <span className="flex flex-col gap-0.5">
                {panels.map((x, i) => (
                  <span key={i}>
                    {interpolate(p.featurePanelItem, {
                      n: i + 1,
                      wall: wallLabel(x.wall),
                      offset: n(x.offsetMm),
                      width: n(x.widthMm),
                      size: x.heightMm != null ? interpolate(p.band, { height: n(x.heightMm), bottom: n(x.bottomMm ?? layout.skirtingMm ?? 0) }) : p.fullHeight,
                      finish: name(x.finish, p.contrast),
                    })}
                    {ledEdgeKeys(x).length ? ` · ${interpolate(p.ledEdges, { edges: ledEdgeKeys(x).map((e) => p.edges[e]).join(sep) })}` : ""}
                  </span>
                ))}
              </span>
            }
          />
        ) : null}
        {mirrors.length > 1 ? (
          <InfoRow
            label={p.mirrors}
            stacked
            value={
              <span className="flex flex-col gap-0.5">
                {mirrors.map((m, i) => (
                  <span key={i}>
                    {interpolate(p.mirrorItem, {
                      n: i + 1,
                      wall: wallLabel(m.wall),
                      offset: n(m.offsetMm),
                      width: n(m.widthMm),
                      height: n(m.heightMm),
                      bottom: n(m.bottomMm),
                    })}
                  </span>
                ))}
              </span>
            }
          />
        ) : null}
        {ms ? (
          <InfoRow
            label={p.mirrorStyle}
            value={`${interpolate(p.mirrorStyleValue, {
              shape: p.shapes[ms.shape] ?? ms.shape,
              frame: p.mirrorFrames[ms.frame] ?? ms.frame,
              tint: p.tints[ms.tint] ?? ms.tint,
            })}${ms.shape === "ROUNDED" ? ` · ${interpolate(p.radius, { radius: n(ms.radiusMm) })}` : ""}`}
          />
        ) : null}
        {hs ? (
          <InfoRow
            label={p.handrailStyle}
            value={`${interpolate(p.handrailStyleValue, {
              profile: p.profiles[hs.profile] ?? hs.profile,
              diameter: n(hs.diameterMm),
              ends: p.ends[hs.ends] ?? hs.ends,
              finish: name(hs.finish, p.asOption),
            })}${hs.wrapCorners ? ` · ${p.wrapCorners}` : ""}`}
          />
        ) : null}
        {c ? (
          <InfoRow
            label={p.ceiling}
            stacked
            value={
              <span className="flex flex-col gap-0.5">
                <span>
                  {!c.lights
                    ? p.ownLights
                    : c.lights.layout === "SPOTS"
                      ? interpolate(p.spots, { rows: n(c.lights.rows), cols: n(c.lights.cols), diameter: n(c.lights.spotDiameterMm) })
                      : c.lights.layout === "LINEAR"
                        ? interpolate(p.linear, { count: n(c.lights.count), direction: p.directions[c.lights.direction] ?? c.lights.direction })
                        : (p.lightLayouts[c.lights.layout] ?? c.lights.layout)}
                </span>
                {c.frameFinish ? <span>{interpolate(p.ceilingFrame, { finish: name(c.frameFinish, "") })}</span> : null}
                {c.dropMm > 0 ? (
                  <span>{interpolate(p.drop, { drop: n(c.dropMm), clear: n((dimensions?.heightMm ?? 0) - c.dropMm) })}</span>
                ) : null}
              </span>
            }
          />
        ) : null}
        {f ? (
          <InfoRow
            label={p.floor}
            stacked
            value={
              <span className="flex flex-col gap-0.5">
                <span>
                  {interpolate(p.floorValue, {
                    pattern: p.patterns[f.pattern] ?? f.pattern,
                    border: n(f.borderMm),
                    finish: name(f.borderFinish, p.contrast),
                  })}
                </span>
                <span>{interpolate(p.sill, { finish: name(f.sillFinish, p.aluminium) })}</span>
              </span>
            }
          />
        ) : null}
        {d ? (
          <InfoRow
            label={p.carDoor}
            stacked
            value={
              <span className="flex flex-col gap-0.5">
                <span>{p.doorStyles[d.style] ?? d.style}</span>
                {d.vision ? (
                  <span>{interpolate(p.vision, { width: n(d.vision.widthMm), height: n(d.vision.heightMm), bottom: n(d.vision.bottomMm) })}</span>
                ) : null}
                {d.frameFinish ? <span>{interpolate(p.jamb, { finish: name(d.frameFinish, "") })}</span> : null}
              </span>
            }
          />
        ) : null}
      </InfoList>
    </div>
  );
}

/** «من بره — الدور»: the landing the factory supplies with the lift, at every floor. */
export function LandingSpecSection({ order }: { order: CabinOrderDetail }) {
  const { t, locale } = useI18n();
  const p = t.cabin.buildSpecPro;
  const b = t.cabin.buildSpec;
  const layout = order.design?.layout ?? null;
  const landing = layout?.landing ?? null;
  // Only a layout from a v2-aware backend says anything about the landing.
  if (!layout || landing === undefined) return null;
  const n = (v: number) => formatNumber(v, locale);
  const name = (ref: CabinOptionRef | null, fallback: string) => (ref ? (optionName(ref, locale) ?? b.unknownFinish) : fallback);
  return (
    <Section title={p.landingTitle} description={p.landingDescription} icon={<DoorClosed />}>
      {landing ? (
        <InfoList data-landing-spec>
          <InfoRow label={p.frame} value={`${p.frames[landing.frame] ?? landing.frame} — ${name(landing.frameFinish, p.steel)}`} />
          <InfoRow
            label={p.lop}
            value={interpolate(p.lopValue, {
              style: p.lopStyles[landing.lop.style] ?? landing.lop.style,
              side: p.sides[landing.lop.side] ?? landing.lop.side,
              height: n(landing.lop.heightMm),
            })}
          />
          <InfoRow label={p.indicator} value={p.indicators[landing.indicator] ?? landing.indicator} />
          {landing.wallFinish ? <InfoRow label={p.landingWall} value={name(landing.wallFinish, "")} /> : null}
        </InfoList>
      ) : (
        <p className="text-sm text-muted-foreground">{p.noLanding}</p>
      )}
    </Section>
  );
}
