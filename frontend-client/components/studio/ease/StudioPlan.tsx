"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Ruler } from "lucide-react";
import { CabinPlanView } from "@/components/cabin/CabinPlanView";
import { useI18n } from "@/lib/i18n";
import { COP_WIDTH_MM, type Scale, type WallId } from "@/lib/cabin/geometry";
import { glassWalls, handrailRuns, wallTreatment, type CabinLayout } from "@/lib/cabin/layout";
import {
  arrowDirection,
  canDelete,
  canMove,
  nudgeAlongWall,
  nudgeCop,
  nudgeDoorOffset,
  nudgeStep,
  planItemKey,
  planItemLabel,
  planItems,
  wallChain,
  type PlanItem,
} from "@/lib/cabin/plan-keyboard";
import { groupForSlot, pickBySlot } from "@/lib/cabin/slots";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { swatchColor } from "@/lib/cabin/swatch";
import type { CabinOption } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { applyDesignTransaction } from "@/lib/store/designTransactions";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";

type Seg = { x1: number; y1: number; x2: number; y2: number };
const INWARD: Record<WallId, [number, number]> = { FRONT: [0, -1], BACK: [0, 1], LEFT: [1, 0], RIGHT: [-1, 0] };

/** A stretch [a, b] mm along a wall, `inset` px in from its edge, in the plan's px space. */
function along(wall: WallId, a: number, b: number, inset: number, g: Scale): Seg {
  const s = g.scale;
  switch (wall) {
    case "FRONT":
      return { x1: g.ox + a * s, y1: g.oy + g.h - inset, x2: g.ox + b * s, y2: g.oy + g.h - inset };
    case "BACK":
      return { x1: g.ox + a * s, y1: g.oy + inset, x2: g.ox + b * s, y2: g.oy + inset };
    case "LEFT":
      return { x1: g.ox + inset, y1: g.oy + a * s, x2: g.ox + inset, y2: g.oy + b * s };
    case "RIGHT":
      return { x1: g.ox + g.w - inset, y1: g.oy + a * s, x2: g.ox + g.w - inset, y2: g.oy + b * s };
  }
}

/** A band [a, b] along a wall from `i0` to `i1` px inside, as a rect. */
function band(wall: WallId, a: number, b: number, i0: number, i1: number, g: Scale) {
  const p = along(wall, a, b, i0, g);
  const q = along(wall, a, b, i1, g);
  const x = Math.min(p.x1, p.x2, q.x1, q.x2);
  const y = Math.min(p.y1, p.y2, q.y1, q.y2);
  return { x, y, width: Math.max(Math.abs(p.x2 - p.x1), Math.abs(q.x1 - p.x1)) || 1, height: Math.max(Math.abs(p.y2 - p.y1), Math.abs(q.y1 - p.y1)) || 1 };
}

const hatch = (widthMm: number, g: Scale) => Math.max(2, Math.round((widthMm * g.scale) / 9));
const lineProps = (s: Seg) => ({ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 });

/**
 * The studio's interactive Top view: the plain plan (doors you can drag, tap to
 * place) plus every fixture — glass walls, per-wall finishes and two-tone
 * splits, the mirror, handrails, feature panel, skirting and the panel — a
 * click on a wall to edit it, full keyboard control and a measurement overlay.
 */
export function StudioPlan({ readOnly = false, onPlaceDoor }: { readOnly?: boolean; onPlaceDoor: (wall: WallId, offsetMm: number) => void }) {
  const t = useStudioText();
  const { locale } = useI18n();
  const elevatorType = useCabinDesignStore((s) => s.elevatorType);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const cop = useCabinDesignStore((s) => s.cop);
  const selectedDoorId = useCabinDesignStore((s) => s.selectedDoorId);
  const rawLayout = useCabinDesignStore((s) => s.layout);
  const selections = useCabinDesignStore((s) => s.selections);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const layoutPlaced = useCabinDesignStore((s) => s.layoutPlaced);
  const selectDoor = useCabinDesignStore((s) => s.selectDoor);
  const moveDoor = useCabinDesignStore((s) => s.moveDoor);
  const placing = useStudioUiStore((s) => s.placingDoor) && !readOnly;
  const selectedWall = useStudioUiStore((s) => s.selectedWall);
  const tool = useStudioUiStore((s) => s.tool);
  const measure = useStudioEaseStore((s) => s.measure);
  const setMeasure = useStudioEaseStore((s) => s.setMeasure);

  const layout: CabinLayout = useMemo(
    () => useCabinDesignStore.getState().drawnLayout(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawLayout, layoutPlaced, selections, catalog, dimensions, doors, cop],
  );
  const items = useMemo(() => planItems(doors, cop, layout), [doors, cop, layout]);
  const [focused, setFocused] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const burst = useRef<{ key: string; at: number } | null>(null);

  const wallGroup = groupForSlot(catalog, "WALL");
  const mainWall = pickBySlot(catalog, selections, "WALL");
  const optionOf = (id: string | null | undefined): CabinOption | undefined =>
    id ? wallGroup?.options.find((o) => o.id === id) : undefined;
  const glass = glassWalls(layout);
  const ctxFor = { doors, cop, layout, dims: dimensions };
  const ctx = useCabinDesignStore.getState().layoutContext();

  /* -------------------------------------------------- selection & editing */

  const openWall = (wall: WallId) => {
    if (readOnly) return;
    useStudioUiStore.getState().setSelectedWall(wall);
    useStudioUiStore.getState().focusOn("walls");
  };
  const openItem = (item: PlanItem) => {
    if (readOnly) return;
    const ui = useStudioUiStore.getState();
    switch (item.kind) {
      case "wall":
        return openWall(item.wall);
      case "door":
        selectDoor(item.id);
        return ui.setTool("doors");
      case "cop":
        return ui.focusOn("cop");
      case "mirror":
        return ui.focusOn("layout", "MIRROR");
      case "featurePanel":
        return ui.focusOn("layout", "FEATURE_PANEL");
      case "handrail":
        return ui.focusOn("layout", "HANDRAIL");
    }
  };

  const say = (text: string) => setAnnounce((prev) => (prev === text ? `${text} ` : text));

  /** One undo step per burst of key presses on the same item. */
  const checkpointOnce = (key: string) => {
    const now = Date.now();
    if (!burst.current || burst.current.key !== key || now - burst.current.at > 1500) useCabinDesignStore.getState().checkpoint();
    burst.current = { key, at: now };
  };

  const move = (item: PlanItem, delta: number) => {
    const s = useCabinDesignStore.getState();
    const key = planItemKey(item);
    if (item.kind === "door") {
      const door = s.doors.find((d) => d.id === item.id);
      if (!door) return;
      const next = nudgeDoorOffset(door, s.doors, s.dimensions, delta);
      if (next === door.offsetMm) return;
      checkpointOnce(key);
      moveDoor(door.id, next);
    } else if (item.kind === "cop" && s.cop) {
      const next = nudgeCop(s.cop, s.doors, s.dimensions, delta);
      if (next.offsetMm === s.cop.offsetMm) return;
      checkpointOnce(key);
      s.moveCop(next.offsetMm);
    } else if (item.kind === "mirror") {
      const current = s.effectiveLayout().mirror;
      if (!current) return;
      const next = nudgeAlongWall(current, s.dimensions, delta);
      if (next.offsetMm === current.offsetMm) return;
      checkpointOnce(key);
      s.setLayout({ mirror: next }, { checkpoint: false });
    } else if (item.kind === "featurePanel") {
      const current = s.effectiveLayout().featurePanel;
      if (!current) return;
      const next = nudgeAlongWall(current, s.dimensions, delta);
      if (next.offsetMm === current.offsetMm) return;
      checkpointOnce(key);
      s.setLayout({ featurePanel: next }, { checkpoint: false });
    }
    const after = useCabinDesignStore.getState();
    say(planItemLabel(item, { doors: after.doors, cop: after.cop, layout: after.drawnLayout(), dims: after.dimensions })[locale]);
  };

  const remove = (item: PlanItem) => {
    const s = useCabinDesignStore.getState();
    const name = planItemLabel(item, ctxFor)[locale];
    burst.current = null;
    if (item.kind === "door") {
      if (!s.removeDoor(item.id)) return say(t("plan.lastDoor"));
    } else if (item.kind === "featurePanel") {
      s.setLayout({ featurePanel: null });
    } else if (item.kind === "mirror") {
      // The mirror follows its option: take the option away too (one undo step).
      const group = groupForSlot(s.catalog, "MIRROR");
      applyDesignTransaction({
        ...(group && !group.isRequired ? { selections: { ...s.selections, [group.id]: [] } } : {}),
        layout: { ...s.effectiveLayout(), mirror: null },
      });
    } else if (item.kind === "handrail") {
      const walls = s.effectiveLayout().handrail.walls.filter((w) => w !== item.wall);
      const group = groupForSlot(s.catalog, "HANDRAIL");
      applyDesignTransaction({
        // No rail left anywhere: the handrail option goes too, or the recommendation would put it back.
        ...(walls.length === 0 && group && !group.isRequired ? { selections: { ...s.selections, [group.id]: [] } } : {}),
        layout: { ...s.effectiveLayout(), handrail: { ...s.effectiveLayout().handrail, walls } },
      });
    } else return say(t("plan.cantDelete"));
    say(fill(t("plan.removed"), { item: name }));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const key = (e.target as Element).getAttribute?.("data-plan-key");
    const item = key ? items.find((i) => planItemKey(i) === key) : null;
    if (!item) return;
    const dir = arrowDirection(e.key);
    if (dir) {
      if (!canMove(item)) return;
      e.preventDefault();
      move(item, dir * nudgeStep(e));
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      if (canDelete(item)) remove(item);
      else say(t("plan.cantDelete"));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openItem(item);
    }
  };

  /* ---------------------------------------------------------------- layers */

  const finishColor = (o: CabinOption | undefined | null) => (o ? swatchColor(o) : mainWall ? swatchColor(mainWall) : "#c9ced3");
  const hit = !readOnly && !placing;

  const under = (g: Scale): ReactNode => {
    const ws = (["FRONT", "BACK", "LEFT", "RIGHT"] as WallId[]).map((wall) => {
      const len = wall === "FRONT" || wall === "BACK" ? dimensions.widthMm : dimensions.depthMm;
      const tr = wallTreatment(layout, wall);
      const isGlass = glass.includes(wall);
      const edge = along(wall, 0, len, 0, g);
      const upper = finishColor(optionOf(tr.optionId));
      const lower = tr.split ? finishColor(optionOf(tr.split.lowerOptionId)) : null;
      const sel = selectedWall === wall && tool === "walls";
      return (
        <g key={wall} data-plan-wall={wall}>
          {isGlass ? (
            <g aria-hidden>
              {/* glazing: a light pane between two thin lines, with mullion ticks */}
              <line {...lineProps(edge)} stroke="#bfe3ea" strokeWidth={6} />
              <line {...lineProps(along(wall, 0, len, -2.5, g))} className="stroke-sky-600/70" strokeWidth={0.8} />
              <line {...lineProps(along(wall, 0, len, 2.5, g))} className="stroke-sky-600/70" strokeWidth={0.8} />
              {Array.from({ length: Math.max(1, Math.floor(len / 500)) }, (_, i) => {
                const at = ((i + 1) * len) / (Math.floor(len / 500) + 1);
                const a = along(wall, at, at, -3, g);
                const b = along(wall, at, at, 3, g);
                return <line key={i} x1={a.x1} y1={a.y1} x2={b.x1} y2={b.y1} className="stroke-sky-600/70" strokeWidth={0.8} />;
              })}
            </g>
          ) : (
            <g aria-hidden>
              {/* the wall's own finish on its inside face; a two-tone wall shows both bands */}
              <line {...lineProps(along(wall, 0, len, 3, g))} stroke={lower ?? upper} strokeWidth={3} strokeOpacity={0.95} />
              {lower && <line {...lineProps(along(wall, 0, len, 6, g))} stroke={upper} strokeWidth={3} strokeDasharray="6 3" />}
            </g>
          )}
          {sel && <line {...lineProps(edge)} className="stroke-primary/35" strokeWidth={12} strokeLinecap="round" aria-hidden />}
          {hit && (
            <rect
              {...band(wall, 0, len, -4, 12, g)}
              data-plan-wall-hit
              fill="transparent"
              style={{ cursor: "pointer" }}
              onClick={() => openWall(wall)}
            />
          )}
        </g>
      );
    });

    // Skirting: a thin inner perimeter, its thickness read from the height (taller = bolder).
    const skirtingOpt = optionOf(layout.skirtingOptionId);
    const sk = layout.skirtingMm > 0 ? Math.max(0.8, Math.min(3, layout.skirtingMm / 60)) : 0;
    const skirting = sk ? (
      <rect
        aria-hidden
        x={g.ox + 9}
        y={g.oy + 9}
        width={g.w - 18}
        height={g.h - 18}
        fill="none"
        stroke={skirtingOpt ? swatchColor(skirtingOpt) : "#9aa1a8"}
        strokeWidth={sk}
        strokeOpacity={0.8}
        rx={1}
      />
    ) : null;

    const fp = layout.featurePanel;
    const fpOpt = optionOf(fp?.optionId);
    const panel = fp ? (
      <g data-plan-fixture="featurePanel" onClick={hit ? () => openItem({ kind: "featurePanel", wall: fp.wall }) : undefined} style={{ cursor: hit ? "pointer" : undefined }}>
        <rect {...band(fp.wall, fp.offsetMm, fp.offsetMm + fp.widthMm, 3, 10, g)} fill={fpOpt ? swatchColor(fpOpt) : "#6e4a32"} className="stroke-foreground/50" strokeWidth={0.6} />
        {fp.led &&
          [fp.offsetMm, fp.offsetMm + fp.widthMm].map((at) => {
            const p = along(fp.wall, at, at, 6.5, g);
            return <circle key={at} cx={p.x1} cy={p.y1} r={1.8} className="fill-electric" />;
          })}
      </g>
    ) : null;

    const m = layout.mirror;
    const mirror = m ? (
      <g data-plan-fixture="mirror" onClick={hit ? () => openItem({ kind: "mirror", wall: m.wall }) : undefined} style={{ cursor: hit ? "pointer" : undefined }}>
        <rect {...band(m.wall, m.offsetMm, m.offsetMm + m.widthMm, 2, 7, g)} fill="#dbe8ef" stroke="#7f98a6" strokeWidth={0.7} />
        {Array.from({ length: hatch(m.widthMm, g) }, (_, i) => {
          const at = m.offsetMm + ((i + 0.5) * m.widthMm) / hatch(m.widthMm, g);
          const a = along(m.wall, at - 30, at - 30, 2.5, g);
          const b = along(m.wall, at + 30, at + 30, 6.5, g);
          return <line key={i} x1={a.x1} y1={a.y1} x2={b.x1} y2={b.y1} stroke="#7f98a6" strokeWidth={0.5} />;
        })}
      </g>
    ) : null;

    const rails = layout.handrail.walls.map((wall) => (
      <g key={wall} data-plan-fixture={`handrail:${wall}`} onClick={hit ? () => openItem({ kind: "handrail", wall }) : undefined} style={{ cursor: hit ? "pointer" : undefined }}>
        {handrailRuns(wall, layout, ctx).map(([a, b]) => {
          const r = along(wall, a, b, 12, g);
          const ends = [along(wall, a + 40, a + 40, 3, g), along(wall, b - 40, b - 40, 3, g)];
          const rr = [along(wall, a + 40, a + 40, 12, g), along(wall, b - 40, b - 40, 12, g)];
          return (
            <g key={a}>
              <line {...lineProps(r)} className="stroke-foreground/75" strokeWidth={2.4} strokeLinecap="round" />
              {ends.map((e, i) => (
                <line key={i} x1={e.x1} y1={e.y1} x2={rr[i].x1} y2={rr[i].y1} className="stroke-foreground/60" strokeWidth={1} />
              ))}
            </g>
          );
        })}
      </g>
    ));

    const copHit =
      cop && hit ? (
        <rect
          {...band(cop.wall, cop.offsetMm, cop.offsetMm + COP_WIDTH_MM, -4, 12, g)}
          fill="transparent"
          style={{ cursor: "pointer" }}
          onClick={() => openItem({ kind: "cop", wall: cop.wall })}
        />
      ) : null;

    return (
      <g>
        {ws}
        {skirting}
        {panel}
        {mirror}
        {rails}
        {copHit}
      </g>
    );
  };

  /** Where an item's focus ring and keyboard proxy go. */
  const itemShape = (item: PlanItem, g: Scale): { x: number; y: number; width: number; height: number } | null => {
    const len = (w: WallId) => (w === "FRONT" || w === "BACK" ? dimensions.widthMm : dimensions.depthMm);
    switch (item.kind) {
      case "wall":
        return band(item.wall, 0, len(item.wall), -5, 9, g);
      case "door": {
        const d = doors.find((x) => x.id === item.id);
        return d ? band(d.wall, d.offsetMm, d.offsetMm + d.widthMm, -6, 16, g) : null;
      }
      case "cop":
        return cop ? band(cop.wall, cop.offsetMm, cop.offsetMm + COP_WIDTH_MM, -4, 12, g) : null;
      case "mirror":
        return layout.mirror ? band(layout.mirror.wall, layout.mirror.offsetMm, layout.mirror.offsetMm + layout.mirror.widthMm, 0, 9, g) : null;
      case "featurePanel":
        return layout.featurePanel
          ? band(layout.featurePanel.wall, layout.featurePanel.offsetMm, layout.featurePanel.offsetMm + layout.featurePanel.widthMm, 1, 12, g)
          : null;
      case "handrail": {
        const runs = handrailRuns(item.wall, layout, ctx);
        if (!runs.length) return null;
        return band(item.wall, runs[0][0], runs[runs.length - 1][1], 9, 15, g);
      }
    }
  };

  const over = (g: Scale): ReactNode => (
    <g>
      {measure && measurements(g)}
      {/* Keyboard proxies, in Tab order: walls, doors, the panel, fixtures. Pointer goes to the plan beneath. */}
      {!readOnly &&
        items.map((item) => {
          const shape = itemShape(item, g);
          if (!shape) return null;
          const key = planItemKey(item);
          const on = focused === key;
          return (
            <rect
              key={key}
              data-plan-key={key}
              role="button"
              tabIndex={0}
              aria-label={planItemLabel(item, ctxFor)[locale]}
              {...shape}
              rx={3}
              fill="transparent"
              pointerEvents="none"
              className={cn("outline-none", on ? "stroke-ring" : "stroke-transparent")}
              strokeWidth={on ? 2 : 0}
              strokeDasharray={on ? "4 2" : undefined}
              onFocus={() => {
                setFocused(key);
                if (item.kind === "door") selectDoor(item.id);
              }}
              onBlur={() => setFocused((f) => (f === key ? null : f))}
            />
          );
        })}
    </g>
  );

  /** Dimension chains along each wall with a door or the panel: corner → opening → corner. */
  function measurements(g: Scale) {
    return (
      <g className="text-primary" fill="currentColor" stroke="currentColor" style={{ direction: "ltr", unicodeBidi: "isolate" }} aria-hidden>
        {(["FRONT", "BACK", "LEFT", "RIGHT"] as WallId[]).flatMap((wall) =>
          wallChain(wall, doors, cop, dimensions).map((seg, i) => {
            const off = -12;
            const l = along(wall, seg.from, seg.to, off, g);
            const [ix, iy] = INWARD[wall];
            const mid = { x: (l.x1 + l.x2) / 2 - ix * 7, y: (l.y1 + l.y2) / 2 - iy * 7 };
            const vertical = wall === "LEFT" || wall === "RIGHT";
            const px = Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
            return (
              <g key={`${wall}-${i}`} opacity={seg.kind === "gap" ? 1 : 0.6}>
                <line {...lineProps(l)} strokeWidth={0.7} />
                {[
                  [l.x1, l.y1],
                  [l.x2, l.y2],
                ].map(([x, y], k) => (
                  <line key={k} x1={x - ix * 3 - iy * 0} y1={y - iy * 3} x2={x + ix * 3} y2={y + iy * 3} strokeWidth={0.7} />
                ))}
                {px > 16 && (
                  <text
                    x={mid.x}
                    y={mid.y + (vertical ? 0 : 3)}
                    fontSize={8}
                    stroke="none"
                    textAnchor="middle"
                    transform={vertical ? `rotate(-90 ${mid.x} ${mid.y})` : undefined}
                    className="font-semibold"
                  >
                    {seg.to - seg.from}
                  </text>
                )}
              </g>
            );
          }),
        )}
        {layout.skirtingMm > 0 && (
          <text x={g.ox + 12} y={g.oy + g.h - 12} fontSize={7.5} stroke="none" className="fill-muted-foreground">
            {fill(t("plan.skirting"), { n: layout.skirtingMm })}
          </text>
        )}
      </g>
    );
  }

  return (
    <div
      className="relative flex h-full min-h-0 w-full items-center justify-center [&>svg]:h-full [&>svg]:max-h-none [&>svg]:w-full"
      onKeyDown={onKeyDown}
    >
      <CabinPlanView
        elevatorType={elevatorType}
        dimensions={dimensions}
        doors={doors}
        cop={cop}
        addMode={placing}
        readOnly={readOnly}
        selectedDoorId={selectedDoorId}
        onPlaceDoor={onPlaceDoor}
        onMoveDoor={(id, offset) => {
          if (!readOnly) moveDoor(id, offset);
        }}
        onSelectDoor={(id) => {
          selectDoor(id);
          if (id && !readOnly) useStudioUiStore.getState().setTool("doors");
        }}
        under={under}
        over={over}
        label={readOnly ? undefined : t("plan.label")}
      />
      <p aria-live="polite" className="sr-only" data-plan-announce>
        {announce}
      </p>
      {!readOnly && (
        <div className="absolute top-0 end-0 flex items-center gap-2 max-lg:hidden">
          <Legend />
        </div>
      )}
      {!readOnly && (
        <button
          type="button"
          aria-pressed={measure}
          onClick={() => setMeasure(!measure)}
          className={cn(
            "absolute top-0 start-0 inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium shadow-xs outline-none backdrop-blur transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            measure ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card/90 text-foreground hover:bg-muted",
          )}
        >
          <Ruler className="size-3.5" aria-hidden />
          {t("plan.measure")}
        </button>
      )}
    </div>
  );
}

/** What the plan's symbols mean. */
function Legend() {
  const t = useStudioText();
  const row = (swatch: ReactNode, label: string) => (
    <span className="flex items-center gap-1">
      <svg width="16" height="8" aria-hidden>
        {swatch}
      </svg>
      {label}
    </span>
  );
  return (
    <div
      aria-label={t("plan.legend")}
      role="note"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border bg-card/85 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur"
    >
      {row(<line x1="0" y1="4" x2="16" y2="4" stroke="#bfe3ea" strokeWidth={5} />, t("plan.glass"))}
      {row(<rect x="1" y="1" width="14" height="6" fill="#dbe8ef" stroke="#7f98a6" strokeWidth={0.7} />, t("plan.mirror"))}
      {row(<line x1="1" y1="4" x2="15" y2="4" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />, t("plan.rail"))}
      {row(<rect x="1" y="1" width="14" height="6" fill="#6e4a32" />, t("plan.panel"))}
    </div>
  );
}
