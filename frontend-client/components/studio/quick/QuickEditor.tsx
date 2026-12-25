"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Check, DoorOpen, Lightbulb, Minus, Plus, SlidersHorizontal, Trash2, Undo2, X, type LucideIcon } from "lucide-react";
import { cabinCarriesDoorLeaves, copFitsOn, doorRange, findDoorSlot, WALLS, wallLengthMm } from "@/lib/cabin/geometry";
import { glassBlocker, LIGHT_TEMPERATURES, wallTreatment } from "@/lib/cabin/layout";
import { featurePanelsOf, MIRROR_SHAPES, MIRROR_STYLE_DEFAULT, mirrorsOf } from "@/lib/cabin/layout-pro";
import { isDraggable } from "@/lib/cabin/quick-parts";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import type { CabinOption, WallId } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { panelOf, useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { SwatchFace } from "../panels/OptionSwatchGrid";
import { rovingRadioKeyDown, rovingTabIndex, useLocalizedName } from "../panels/shared";
import { fill } from "../tools";
import { usePartName } from "./partName";

/* ------------------------------------------------------------- small pieces */

function Chip({
  icon: Icon,
  on,
  disabled,
  title,
  danger,
  role,
  onClick,
  children,
}: {
  icon?: LucideIcon;
  on?: boolean;
  disabled?: boolean;
  title?: string;
  danger?: boolean;
  role?: "radio";
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role={role}
      {...(role ? { "aria-checked": !!on } : on === undefined ? {} : { "aria-pressed": on })}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45 lg:h-9 lg:px-3 lg:text-xs",
        on
          ? "border-primary bg-primary text-primary-foreground"
          : danger
            ? "border-border bg-card text-destructive hover:bg-destructive-soft"
            : "border-border bg-card text-foreground hover:bg-muted",
      )}
    >
      {Icon && <Icon className="size-4" strokeWidth={1.75} aria-hidden />}
      {children}
    </button>
  );
}

/** A named run of chips. */
function Group({ label, radio, children }: { label: string; radio?: boolean; children: ReactNode }) {
  return (
    <div role={radio ? "radiogroup" : "group"} aria-label={label} className="flex shrink-0 items-center gap-1.5 lg:shrink lg:flex-wrap">
      <span className="shrink-0 whitespace-nowrap pe-0.5 text-xs text-muted-foreground lg:w-full">{label}</span>
      {children}
    </div>
  );
}

/** The part's finishes: one row to swipe on a phone, a short grid in the desktop card. */
function Finishes({ options, value, onChoose, label }: { options: CabinOption[]; value: string | null; onChoose: (id: string) => void; label: string }) {
  const nameOf = useLocalizedName();
  const row = useRef<HTMLDivElement>(null);
  const current = options.findIndex((o) => o.id === value);
  // Open on the finish in use, not on the first of thirty.
  useEffect(() => {
    row.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, []);
  if (!options.length) return null;
  return (
    <div
      ref={row}
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => rovingRadioKeyDown(e, options.length, current, (i) => onChoose(options[i].id))}
      className="flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 [scrollbar-width:none] lg:grid lg:max-h-[176px] lg:grid-cols-4 lg:overflow-y-auto lg:overscroll-contain lg:px-3 lg:[scrollbar-width:thin]"
    >
      {options.map((o, i) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={nameOf(o)}
            title={nameOf(o)}
            tabIndex={rovingTabIndex(i, current)}
            onClick={() => onChoose(o.id)}
            className="group w-[68px] shrink-0 rounded-md text-start outline-none lg:w-auto"
          >
            <SwatchFace
              option={o}
              className={cn(
                "relative block h-12 w-full overflow-hidden rounded-md border group-focus-visible:ring-2 group-focus-visible:ring-ring",
                on ? "border-primary ring-2 ring-primary" : "border-border-strong/60",
              )}
            >
              {on && (
                <span className="absolute end-1 top-1 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3" strokeWidth={3} />
                </span>
              )}
            </SwatchFace>
            <span className={cn("mt-1 block truncate text-xs leading-4", on ? "font-semibold text-foreground" : "text-muted-foreground")}>{nameOf(o)}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------- what a part offers */

/** The parts' editors read the store fresh on every change of the design. */
function useDesign() {
  useCabinDesignStore((s) => s.layout);
  useCabinDesignStore((s) => s.selections);
  useCabinDesignStore((s) => s.doors);
  useCabinDesignStore((s) => s.cop);
  useCabinDesignStore((s) => s.dimensions);
  useCabinDesignStore((s) => s.catalog);
  const store = useCabinDesignStore.getState();
  return { store, layout: store.effectiveLayout() };
}

const groupOf = (slot: "WALL" | "FLOOR" | "CEILING" | "DOOR" | "COP" | "MIRROR" | "HANDRAIL") => groupForSlot(useCabinDesignStore.getState().catalog, slot);
const chosenIn = (slot: Parameters<typeof groupOf>[0]) => {
  const group = groupOf(slot);
  return (group && useCabinDesignStore.getState().selections[group.id]?.[0]) ?? null;
};

/** The finishes of a catalog group, chosen for the design. */
function GroupFinishes({ slot, label }: { slot: Parameters<typeof groupOf>[0]; label: string }) {
  const { store } = useDesign();
  const group = groupOf(slot);
  if (!group) return null;
  const value = chosenIn(slot);
  // Tapping the chosen one again would take it away: removing has its own button.
  return <Finishes options={group.options} value={value} label={label} onChoose={(id) => id !== value && store.toggleOption(group.id, id)} />;
}

const Actions = ({ children }: { children: ReactNode }) => (
  <div className="flex items-center gap-3 overflow-x-auto overscroll-x-contain px-4 py-1 [scrollbar-width:none] lg:flex-wrap lg:gap-2 lg:overflow-visible lg:px-3">{children}</div>
);

function WallMoves({ value, fits, onChange }: { value: WallId; fits?: (wall: WallId) => boolean; onChange: (wall: WallId) => void }) {
  const t = useStudioText();
  return (
    <Group label={t("quick.moveTo")} radio>
      {WALLS.map((w) => {
        const room = w === value || !fits || fits(w);
        return (
          <Chip key={w} role="radio" on={w === value} disabled={!room} title={room ? undefined : t("quick.full")} onClick={() => w !== value && onChange(w)}>
            {t(`wall.${w}`)}
          </Chip>
        );
      })}
    </Group>
  );
}

function WallParts({ wall }: { wall: WallId }) {
  const t = useStudioText();
  const { store, layout } = useDesign();
  const scope = useStudioUiStore((s) => s.quickScope);
  const ui = useStudioUiStore.getState();
  const group = groupOf("WALL");
  const main = chosenIn("WALL");
  const own = wallTreatment(layout, wall);
  const blocker = glassBlocker(wall, store.layoutContext());
  const mirrors = mirrorsOf(layout);
  const mirrorHere = mirrors.findIndex((m) => m.wall === wall);
  const railHere = layout.handrail.walls.includes(wall);
  const hasDoor = store.doors.some((d) => d.wall === wall);
  const profile = store.profile();
  const doorSlot = findDoorSlot(wall, wallLengthMm(wall, store.dimensions) / 2, profile.defaults.doorWidthMm, store.doors, store.dimensions);
  const doorRoom = store.doors.length < profile.limits.maxDoors && !!doorSlot && doorSlot.widthMm >= profile.limits.minDoorWidthMm;
  const choose = (id: string) => (scope === "all" ? store.setAllWallsFinish(id) : store.setWallFinish(wall, id === main ? null : id));
  return (
    <>
      {own.glass ? (
        <p className="px-4 py-2 text-[13px] text-muted-foreground lg:px-3">{t("walls.glassOn")}</p>
      ) : (
        group && <Finishes options={group.options} value={own.optionId ?? main} label={t("walls.finish")} onChoose={choose} />
      )}
      <Actions>
        {!own.glass && (
          <Group label={t("quick.scope")} radio>
            <Chip role="radio" on={scope === "one"} onClick={() => ui.setQuickScope("one")}>{t("quick.one")}</Chip>
            <Chip role="radio" on={scope === "all"} onClick={() => ui.setQuickScope("all")}>{t("quick.every")}</Chip>
          </Group>
        )}
        <Group label={t("quick.addHere")}>
          {/* Already here: the chip opens it. */}
          {!!groupOf("MIRROR")?.options.length && !hasDoor && !own.glass && (
            <Chip icon={mirrorHere >= 0 ? Check : Plus} onClick={() => (mirrorHere >= 0 ? null : store.placeOnWall("MIRROR", wall), ui.openQuick("MIRROR", { index: Math.max(0, mirrorHere) }))}>
              {t("quick.mirror")}
            </Chip>
          )}
          {!!groupOf("HANDRAIL")?.options.length && (
            <Chip icon={railHere ? Check : Plus} onClick={() => (railHere ? null : store.placeOnWall("HANDRAIL", wall), ui.openQuick("HANDRAIL"))}>
              {t("quick.handrail")}
            </Chip>
          )}
          {doorRoom && (
            <Chip
              icon={DoorOpen}
              onClick={() => {
                const before = new Set(store.doors.map((d) => d.id));
                if (!store.addDoor(wall)) return;
                const added = useCabinDesignStore.getState().doors.find((d) => !before.has(d.id));
                if (added) {
                  store.selectDoor(added.id);
                  ui.openQuick(`DOOR:${added.id}`);
                }
              }}
            >
              {t("quick.door")}
            </Chip>
          )}
          {(own.glass || !blocker) && (
            <Chip on={own.glass} onClick={() => store.setWallGlass(wall, !own.glass)}>
              {own.glass ? t("quick.solid") : t("walls.glass")}
            </Chip>
          )}
        </Group>
      </Actions>
    </>
  );
}

function CeilingParts() {
  const t = useStudioText();
  const { store, layout } = useDesign();
  const lighting = layout.lighting ?? null;
  return (
    <>
      <GroupFinishes slot="CEILING" label={t("tool.ceiling")} />
      <Actions>
        <Group label={t("light.temperature")} radio>
          {LIGHT_TEMPERATURES.map((temperature) => (
            <Chip key={temperature} role="radio" on={lighting?.temperature === temperature} onClick={() => store.setLighting({ temperature })}>
              {t(`light.${temperature}` as StudioKey)}
            </Chip>
          ))}
        </Group>
        <Chip icon={Lightbulb} on={!!lighting?.cove} onClick={() => store.setLighting({ cove: !lighting?.cove })}>
          {t("light.cove")}
        </Chip>
      </Actions>
    </>
  );
}

function CopParts() {
  const t = useStudioText();
  const { store } = useDesign();
  return (
    <>
      <GroupFinishes slot="COP" label={t("tool.cop")} />
      {store.cop && (
        <Actions>
          <WallMoves value={store.cop.wall} fits={(w) => copFitsOn(w, store.doors, store.dimensions)} onChange={(w) => void store.setCopWall(w)} />
        </Actions>
      )}
    </>
  );
}

function DoorParts({ id }: { id: string }) {
  const t = useStudioText();
  const { store } = useDesign();
  const door = store.doors.find((d) => d.id === id);
  if (!door) return null;
  const profile = store.profile();
  const { minDoorWidthMm: min, maxDoorWidthMm } = profile.limits;
  const [start, end] = doorRange(door, store.doors, store.dimensions);
  const max = Math.max(min, Math.min(maxDoorWidthMm, end - start));
  const landing = !cabinCarriesDoorLeaves(store.elevatorType);
  const fits = (wall: WallId) => {
    const slot = findDoorSlot(wall, wallLengthMm(wall, store.dimensions) / 2, door.widthMm, store.doors, store.dimensions, id);
    return !!slot && slot.widthMm >= min;
  };
  const step =
    "grid size-10 place-items-center rounded-full border border-border bg-card outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45 lg:size-9";
  return (
    <>
      <GroupFinishes slot="DOOR" label={t("quick.door")} />
      <Actions>
        <Group label={t("quick.width")}>
          <button type="button" className={step} aria-label={`${t("quick.width")} −50`} disabled={door.widthMm <= min} onClick={() => store.setDoorWidth(id, Math.max(min, door.widthMm - 50))}>
            <Minus className="size-4" aria-hidden />
          </button>
          <output className="min-w-16 text-center text-[13px] font-semibold tabular-nums">
            <bdi dir="ltr">{door.widthMm}</bdi> {t("unit.mm")}
          </output>
          <button type="button" className={step} aria-label={`${t("quick.width")} +50`} disabled={door.widthMm >= max} onClick={() => store.setDoorWidth(id, Math.min(max, door.widthMm + 50))}>
            <Plus className="size-4" aria-hidden />
          </button>
        </Group>
        <Group label={t(landing ? "doors.landingType" : "doors.opening")} radio>
          {profile.openings.map((opening) => (
            <Chip key={opening} role="radio" on={(door.opening ?? profile.defaults.opening) === opening} onClick={() => store.setDoorOpening(id, opening)}>
              {t(`opening.${opening}`)}
            </Chip>
          ))}
        </Group>
        <WallMoves value={door.wall} fits={fits} onChange={(w) => void store.setDoorWall(id, w)} />
        {store.doors.length > 1 && (
          <Chip icon={Trash2} danger onClick={() => store.removeDoor(id) && useStudioUiStore.getState().closeQuick()}>
            {t("quick.remove")}
          </Chip>
        )}
      </Actions>
    </>
  );
}

function MirrorParts({ index }: { index: number }) {
  const t = useStudioText();
  const { store, layout } = useDesign();
  const mirror = mirrorsOf(layout)[index] ?? mirrorsOf(layout)[0];
  const group = groupOf("MIRROR");
  if (!mirror || !group) return null;
  const shape = (layout.mirrorStyle ?? MIRROR_STYLE_DEFAULT).shape;
  const at = Math.max(0, mirrorsOf(layout).indexOf(mirror));
  return (
    <>
      <GroupFinishes slot="MIRROR" label={t("quick.mirror")} />
      <Actions>
        <Group label={t("quick.shape")} radio>
          {MIRROR_SHAPES.map((s) => (
            <Chip key={s} role="radio" on={s === shape} onClick={() => store.setMirrorStyle({ shape: s })}>
              {t(`pro.shape.${s}` as StudioKey)}
            </Chip>
          ))}
        </Group>
        <WallMoves
          value={mirror.wall}
          fits={(w) => !store.doors.some((d) => d.wall === w) && !wallTreatment(layout, w).glass}
          onChange={(wall) => {
            const length = wallLengthMm(wall, store.dimensions);
            const widthMm = Math.min(mirror.widthMm, length);
            store.updateMirror(at, { wall, widthMm, offsetMm: Math.round((length - widthMm) / 2) });
          }}
        />
        <Chip
          icon={Trash2}
          danger
          onClick={() => {
            const chosen = chosenIn("MIRROR");
            if (at > 0) store.removeExtraMirror();
            else if (chosen) store.toggleOption(group.id, chosen);
            useStudioUiStore.getState().closeQuick();
          }}
        >
          {t("quick.remove")}
        </Chip>
      </Actions>
    </>
  );
}

function HandrailParts() {
  const t = useStudioText();
  const { store, layout } = useDesign();
  const group = groupOf("HANDRAIL");
  const { walls } = layout.handrail;
  return (
    <>
      <GroupFinishes slot="HANDRAIL" label={t("quick.handrail")} />
      <Actions>
        <Group label={t("quick.railHere")}>
          {WALLS.map((w) => (
            <Chip
              key={w}
              on={walls.includes(w)}
              // A chosen handrail is always on at least one wall.
              disabled={walls.length === 1 && walls[0] === w}
              onClick={() => store.setLayout({ handrail: { ...layout.handrail, walls: walls.includes(w) ? walls.filter((x) => x !== w) : [...walls, w] } })}
            >
              {t(`wall.${w}`)}
            </Chip>
          ))}
        </Group>
        <Group label={t("layout.handrailHeight")} radio>
          {[850, 900, 1000].map((h) => (
            <Chip key={h} role="radio" on={layout.handrail.heightMm === h} onClick={() => store.setLayout({ handrail: { ...layout.handrail, heightMm: h } })}>
              <bdi dir="ltr">{h}</bdi> {t("unit.mm")}
            </Chip>
          ))}
        </Group>
        <Chip
          icon={Trash2}
          danger
          onClick={() => {
            const chosen = chosenIn("HANDRAIL");
            if (group && chosen) store.toggleOption(group.id, chosen);
            useStudioUiStore.getState().closeQuick();
          }}
        >
          {t("quick.remove")}
        </Chip>
      </Actions>
    </>
  );
}

function FeaturePanelParts({ index }: { index: number }) {
  const t = useStudioText();
  const { store, layout } = useDesign();
  const panels = featurePanelsOf(layout);
  const at = panels[index] ? index : 0;
  const panel = panels[at];
  const group = groupOf("WALL");
  if (!panel) return null;
  return (
    <>
      {group && <Finishes options={group.options} value={panel.optionId} label={t("layout.panelFinish")} onChoose={(optionId) => store.updateFeaturePanel(at, { optionId })} />}
      <Actions>
        <Chip
          icon={Lightbulb}
          on={panel.led}
          onClick={() => store.updateFeaturePanel(at, { led: !panel.led, ...(panel.ledEdges ? { ledEdges: { ...panel.ledEdges, sides: !panel.led } } : {}) })}
        >
          {t("quick.led")}
        </Chip>
        <WallMoves
          value={panel.wall}
          fits={(w) => !store.doors.some((d) => d.wall === w)}
          onChange={(wall) => store.updateFeaturePanel(at, { wall, offsetMm: Math.max(0, Math.round((wallLengthMm(wall, store.dimensions) - panel.widthMm) / 2)) })}
        />
        <Chip
          icon={Trash2}
          danger
          onClick={() => {
            store.removeFeaturePanel(at);
            useStudioUiStore.getState().closeQuick();
          }}
        >
          {t("quick.remove")}
        </Chip>
      </Actions>
    </>
  );
}

/* --------------------------------------------------------------- the editor */

/**
 * The tapped part's own editor: its finishes and the few things people change on it, right where they tapped.
 * Desktop: a card beside the part. Phones: a low strip in the sheet's place, so the cabin keeps the screen.
 * Everything else about the part stays one tap away («كل الاختيارات» opens its full panel).
 */
export function QuickEditor({ compact, className, style }: { compact: boolean; className?: string; style?: React.CSSProperties }) {
  const t = useStudioText();
  const nameOf = usePartName();
  const quick = useStudioUiStore((s) => s.quick);
  const canUndo = useCabinDesignStore((s) => s.past.length > 0);
  // The part went away (undo, a removed door or mirror): so does its editor.
  const alive = useCabinDesignStore((s) => {
    if (!quick) return false;
    if (quick.key.startsWith("DOOR:")) return s.doors.some((d) => `DOOR:${d.id}` === quick.key);
    if (quick.key === "COP") return !!s.cop;
    if (quick.key === "MIRROR") return s.layoutContext().hasMirror;
    if (quick.key === "HANDRAIL") return s.layoutContext().hasHandrail;
    if (quick.key === "FEATURE_PANEL") return featurePanelsOf(s.effectiveLayout()).length > 0;
    return true;
  });
  useEffect(() => {
    if (quick && !alive) useStudioUiStore.getState().closeQuick();
  }, [quick, alive]);
  useEffect(() => {
    if (!quick) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      useStudioUiStore.getState().closeQuick();
      document.querySelector<HTMLElement>("[data-studio-canvas]")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quick]);
  if (!quick || !alive) return null;

  const { key, index } = quick;
  const name = nameOf(key);
  const round =
    "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 lg:size-8";
  return (
    <section
      role="region"
      aria-label={fill(t("quick.edit"), { part: name })}
      data-quick-editor={key.split(":")[0]}
      style={style}
      className={cn(
        "z-20 flex flex-col bg-card text-foreground shadow-3",
        compact ? "absolute inset-x-0 bottom-0 rounded-t-sheet pb-[max(env(safe-area-inset-bottom),12px)]" : "absolute w-[284px] overflow-y-auto rounded-lg border border-border pb-3",
        className,
      )}
    >
      <header className="flex items-center gap-1 pe-2 ps-4 pt-2 lg:ps-3">
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold lg:text-sm">{name}</h2>
        <button
          type="button"
          onClick={() => useStudioUiStore.getState().focusOn(...panelOf(key))}
          className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium text-primary outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
        >
          <SlidersHorizontal className="size-4" strokeWidth={1.75} aria-hidden />
          {t("quick.all")}
        </button>
        <button type="button" className={round} aria-label={t("action.undo")} title={t("action.undo")} disabled={!canUndo} onClick={() => useCabinDesignStore.getState().undo()}>
          <Undo2 className="size-[18px] rtl:-scale-x-100" strokeWidth={1.75} aria-hidden />
        </button>
        <button type="button" className={round} aria-label={t("quick.close")} title={t("quick.close")} onClick={() => useStudioUiStore.getState().closeQuick()}>
          <X className="size-[18px]" strokeWidth={1.75} aria-hidden />
        </button>
      </header>
      {isDraggable(key) && <p className="px-4 pb-1 text-xs text-muted-foreground lg:px-3">{t("quick.drag")}</p>}
      {/* A new part starts its rows from their own place. */}
      <div key={`${key}:${index}`} className="space-y-2 pt-1">
        {key.startsWith("WALL:") && <WallParts wall={key.slice(5) as WallId} />}
        {key.startsWith("DOOR:") && <DoorParts id={key.slice(5)} />}
        {key === "FLOOR" && <GroupFinishes slot="FLOOR" label={t("tool.floor")} />}
        {key === "CEILING" && <CeilingParts />}
        {key === "COP" && <CopParts />}
        {key === "MIRROR" && <MirrorParts index={index} />}
        {key === "HANDRAIL" && <HandrailParts />}
        {key === "FEATURE_PANEL" && <FeaturePanelParts index={index} />}
      </div>
    </section>
  );
}
