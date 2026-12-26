"use client";

import { useEffect, useRef, useState } from "react";
import { MousePointerClick, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cabinCarriesDoorLeaves, doorRange, findDoorSlot, WALLS, wallLengthMm } from "@/lib/cabin/geometry";
import { groupForSlot, pickBySlot } from "@/lib/cabin/slots";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import type { DoorOpening, DoorPlacement, WallId } from "@/lib/cabin/types";
import { DOOR_HEADROOM_MM, useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";
import { OpeningGlyph } from "./OpeningGlyph";
import { MaterialBrowser } from "./MaterialBrowser";
import {
  NumberField,
  OffsetSlider,
  PanelNote,
  PanelSection,
  WallPicker,
  rovingRadioKeyDown,
  rovingTabIndex,
  useLocalizedName,
} from "./shared";
import { CarDoorProSection } from "./CarDoorProSection";

export function DoorsPanel() {
  const pro = useStudioUiStore((s) => s.mode === "pro");
  return (
    <div className="space-y-6">
      {pro ? <ProDoors /> : <SimpleDoors />}
      <DoorFinish />
      {pro && <DoorInsideFinish />}
      {/* v2: panel style, vision window, jamb finish */}
      {pro && <CarDoorProSection />}
    </div>
  );
}

/** Whether a door of `width` fits somewhere on `wall` (ignoring door `exceptId`). */
function useWallHasRoom() {
  const doors = useCabinDesignStore((s) => s.doors);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const profile = useCabinDesignStore((s) => s.profile());
  return (wall: WallId, width = profile.defaults.doorWidthMm, exceptId?: string) => {
    const slot = findDoorSlot(wall, wallLengthMm(wall, dimensions) / 2, width, doors, dimensions, exceptId);
    return !!slot && slot.widthMm >= profile.limits.minDoorWidthMm;
  };
}

/* ------------------------------------------------------------------ simple */

function SimpleDoors() {
  const t = useStudioText();
  const profile = useCabinDesignStore((s) => s.profile());
  // Not HOME: the opening type is the landing door's, not the cabin's.
  const landing = !cabinCarriesDoorLeaves(useCabinDesignStore((s) => s.elevatorType));
  const doors = useCabinDesignStore((s) => s.doors);
  const setAllDoorOpenings = useCabinDesignStore((s) => s.setAllDoorOpenings);
  const addDoor = useCabinDesignStore((s) => s.addDoor);
  const removeDoor = useCabinDesignStore((s) => s.removeDoor);
  const hasRoom = useWallHasRoom();

  const current = doors[0]?.opening ?? profile.defaults.opening;
  const back = doors.find((d) => d.wall === "BACK");
  const canThrough = profile.limits.maxDoors >= 2;
  // Through car = a back door alongside another one. A lone back door is the
  // cabin's only entrance: switching "on" then adds the front door instead.
  const through = !!back && doors.length >= 2;
  const addWall = back ? "FRONT" : "BACK";
  const throughDisabled = !through && (doors.length >= profile.limits.maxDoors || !hasRoom(addWall));
  const currentIndex = profile.openings.indexOf(current);

  return (
    <>
      <PanelSection title={t(landing ? "doors.landingType" : "doors.opening")}>
        <div
          role="radiogroup"
          aria-label={t(landing ? "doors.landingType" : "doors.opening")}
          onKeyDown={(e) =>
            rovingRadioKeyDown(e, profile.openings.length, currentIndex, (i) => setAllDoorOpenings(profile.openings[i]))
          }
          className={cn("grid gap-2", profile.openings.length === 3 ? "grid-cols-3" : "grid-cols-2")}
        >
          {profile.openings.map((opening, i) => {
            const on = current === opening;
            return (
              <button
                key={opening}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={t(`opening.${opening}`)}
                tabIndex={rovingTabIndex(i, currentIndex)}
                title={t(`openingHint.${opening}`)}
                onClick={() => setAllDoorOpenings(opening)}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-lg border px-2 pt-3 pb-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-accent/60 text-primary ring-1 ring-primary" : "border-border text-foreground/75 hover:border-border-strong hover:bg-muted/50",
                )}
              >
                <OpeningGlyph opening={opening} className="h-11 w-14" />
                <span className="text-xs font-semibold text-foreground">{t(`opening.${opening}`)}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t(`openingHint.${current}`)} {doors.length > 1 && t("doors.appliesAll")}
        </p>
        {landing && <p className="text-xs leading-relaxed text-muted-foreground">{t("doors.landingHint")}</p>}
      </PanelSection>

      {canThrough && (
        <label
          className={cn(
            "flex items-start gap-3 rounded-lg border border-border p-3",
            throughDisabled ? "opacity-60" : "cursor-pointer hover:bg-muted/40",
          )}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-foreground">{t("doors.throughCar")}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {throughDisabled ? t("doors.noRoom") : t("doors.throughCarHint")}
            </span>
          </span>
          <Switch
            checked={through}
            disabled={throughDisabled}
            label={t("doors.throughCar")}
            onChange={(on) => {
              if (on) addDoor(addWall);
              else if (back) removeDoor(back.id); // the store never removes the last door
            }}
          />
        </label>
      )}
    </>
  );
}

function Switch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
        checked ? "bg-primary" : "bg-border-strong",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute top-0.5 size-4 rounded-full bg-card shadow-xs transition-[inset-inline-start]",
          checked ? "start-[18px]" : "start-0.5",
        )}
      />
    </button>
  );
}

/* --------------------------------------------------------------------- pro */

function ProDoors() {
  const t = useStudioText();
  const profile = useCabinDesignStore((s) => s.profile());
  const doors = useCabinDesignStore((s) => s.doors);
  const addDoor = useCabinDesignStore((s) => s.addDoor);
  const placing = useStudioUiStore((s) => s.placingDoor);
  const setPlacing = useStudioUiStore((s) => s.setPlacingDoor);
  const view = useStudioUiStore((s) => s.view);
  const setView = useStudioUiStore((s) => s.setView);
  const hasRoom = useWallHasRoom();
  const full = doors.length >= profile.limits.maxDoors;
  const firstFree = WALLS.find((w) => hasRoom(w)) ?? "FRONT";
  const [addWall, setAddWall] = useState<WallId>(firstFree);
  const wall = hasRoom(addWall) ? addWall : firstFree;

  // A full cabin cannot take another door: drop a pending placement.
  useEffect(() => {
    if (full && placing) setPlacing(false);
  }, [full, placing, setPlacing]);

  return (
    <>
      <PanelSection
        title={t("tool.doors")}
        aside={
          <span className="text-xs tabular-nums text-muted-foreground">
            {doors.length} / {profile.limits.maxDoors}
          </span>
        }
      >
        {doors.length === 0 && <PanelNote tone="destructive">{t("doors.none")}</PanelNote>}
        <ol className="space-y-2">
          {doors.map((door, i) => (
            <DoorCard key={door.id} door={door} index={i} />
          ))}
        </ol>
      </PanelSection>

      <PanelSection title={t("doors.add")}>
        {full ? (
          <PanelNote>{fill(t("doors.max"), { n: profile.limits.maxDoors })}</PanelNote>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Select value={wall} onValueChange={(v) => setAddWall(v as WallId)}>
                <SelectTrigger aria-label={t("doors.addOn")} className="h-9 flex-1 px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WALLS.map((w) => (
                    <SelectItem key={w} value={w} disabled={!hasRoom(w)}>
                      {t("doors.addOn")} {t(`wall.${w}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" size="sm" className="h-9" disabled={!hasRoom(wall)} onClick={() => addDoor(wall)}>
                <Plus className="size-4" aria-hidden />
                {t("doors.add")}
              </Button>
            </div>
            <Button
              type="button"
              size="sm"
              variant={placing ? "default" : "outline"}
              aria-pressed={placing}
              className="h-9 w-full"
              onClick={() => {
                // Elevations cannot take a click on a side wall: place in 3D.
                if (!placing && (view === "front" || view === "side")) setView("3d");
                setPlacing(!placing);
              }}
            >
              {placing ? <X className="size-4" aria-hidden /> : <MousePointerClick className="size-4" aria-hidden />}
              {placing ? t("doors.cancelPlace") : t("doors.place")}
            </Button>
            {placing && <p className="text-xs text-info">{t("doors.placing")}</p>}
          </div>
        )}
      </PanelSection>
    </>
  );
}

function DoorCard({ door, index }: { door: DoorPlacement; index: number }) {
  const t = useStudioText();
  const openingLabel = cabinCarriesDoorLeaves(useCabinDesignStore((s) => s.elevatorType))
    ? "doors.openingShort"
    : "doors.landingShort";
  const doors = useCabinDesignStore((s) => s.doors);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const profile = useCabinDesignStore((s) => s.profile());
  const selected = useCabinDesignStore((s) => s.selectedDoorId === door.id);
  const selectDoor = useCabinDesignStore((s) => s.selectDoor);
  const setDoorWall = useCabinDesignStore((s) => s.setDoorWall);
  const moveDoor = useCabinDesignStore((s) => s.moveDoor);
  const setDoorWidth = useCabinDesignStore((s) => s.setDoorWidth);
  const setDoorHeight = useCabinDesignStore((s) => s.setDoorHeight);
  const setDoorOpening = useCabinDesignStore((s) => s.setDoorOpening);
  const removeDoor = useCabinDesignStore((s) => s.removeDoor);
  const hasRoom = useWallHasRoom();
  const ref = useRef<HTMLLIElement>(null);

  // Selected from the canvas: bring the card into view.
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  const l = profile.limits;
  const [start, end] = doorRange(door, doors, dimensions);
  const maxWidth = Math.max(l.minDoorWidthMm, Math.min(l.maxDoorWidthMm, end - start));
  const maxHeight = Math.max(l.minDoorHeightMm, Math.min(l.maxDoorHeightMm, dimensions.heightMm - DOOR_HEADROOM_MM));
  const n = index + 1;

  return (
    <li
      ref={ref}
      onFocusCapture={() => !selected && selectDoor(door.id)}
      onPointerDown={() => !selected && selectDoor(door.id)}
      className={cn(
        "space-y-3 rounded-lg border p-3 transition-colors",
        selected ? "border-primary bg-accent/40 ring-1 ring-primary" : "border-border",
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "flex size-6 items-center justify-center rounded-full text-xs font-bold tabular-nums",
            selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
          )}
        >
          {n}
        </span>
        <span className="text-sm font-semibold text-foreground">{fill(t("doors.door"), { n })}</span>
        <span className="text-xs text-muted-foreground">· {t(`wall.${door.wall}`)}</span>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="ms-auto size-7 text-destructive hover:bg-destructive-soft hover:text-destructive"
          disabled={doors.length <= 1}
          title={doors.length <= 1 ? t("doors.minOne") : undefined}
          aria-label={`${t("doors.remove")} ${n}`}
          onClick={() => removeDoor(door.id)}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>

      <WallPicker
        label={`${t("doors.wall")} · ${fill(t("doors.door"), { n })}`}
        value={door.wall}
        onChange={(w) => setDoorWall(door.id, w)}
        fits={(w) => hasRoom(w, door.widthMm, door.id)}
        noRoom={t("doors.noRoom")}
      />

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">{t("doors.position")}</span>
        <OffsetSlider
          label={fill(t("doors.positionOf"), { n })}
          value={door.offsetMm}
          min={start}
          max={end - door.widthMm}
          onMove={(v) => moveDoor(door.id, v)}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label={t("doors.width")}
          value={door.widthMm}
          min={l.minDoorWidthMm}
          max={maxWidth}
          unit={t("unit.mm")}
          onCommit={(v) => setDoorWidth(door.id, v)}
          hint={fill(t("size.range"), { min: l.minDoorWidthMm, max: maxWidth })}
        />
        <NumberField
          label={t("doors.height")}
          value={door.heightMm ?? profile.defaults.doorHeightMm}
          min={l.minDoorHeightMm}
          max={maxHeight}
          unit={t("unit.mm")}
          onCommit={(v) => setDoorHeight(door.id, v)}
          hint={fill(t("size.range"), { min: l.minDoorHeightMm, max: maxHeight })}
        />
      </div>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted-foreground">{t(openingLabel)}</span>
        <Select
          value={door.opening ?? profile.defaults.opening}
          onValueChange={(v) => setDoorOpening(door.id, v as DoorOpening)}
        >
          <SelectTrigger aria-label={`${t(openingLabel)} · ${fill(t("doors.door"), { n })}`} className="h-9 px-3">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {profile.openings.map((o) => (
              <SelectItem key={o} value={o}>
                <span className="flex items-center gap-2">
                  <OpeningGlyph opening={o} className="h-5 w-6 text-muted-foreground" />
                  {t(`opening.${o}`)}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    </li>
  );
}

/* ------------------------------------------------------------ door finish */

/**
 * The DOOR slot's finish, restyled from the doors tool. On a HOME car it
 * finishes the door leaves (the catalog's own group name); every other car
 * has no leaves, so there it only finishes the jamb frame and says so.
 */
function DoorFinish() {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const catalog = useCabinDesignStore((s) => s.catalog);
  const leaves = cabinCarriesDoorLeaves(useCabinDesignStore((s) => s.elevatorType));
  const group = groupForSlot(catalog, "DOOR");
  if (!group || !group.options.length) return null;
  const title = leaves ? nameOf(group) : t("doors.frameFinish");
  return (
    <PanelSection title={title}>
      <MaterialBrowser group={group} label={title} variant={pro ? "compact" : "large"} detail={pro} />
    </PanelSection>
  );
}

/**
 * Pro: the inside face of the car door(s) in one of the wall finishes, so the
 * doors can match (or contrast with) the walls. Default: the door option's finish.
 */
function DoorInsideFinish() {
  const t = useStudioText();
  const catalog = useCabinDesignStore((s) => s.catalog);
  const selections = useCabinDesignStore((s) => s.selections);
  useCabinDesignStore((s) => s.layout);
  const value = useCabinDesignStore.getState().effectiveLayout().doorFinishOptionId ?? null;
  const setDoorFinish = useCabinDesignStore((s) => s.setDoorFinish);
  const wallGroup = groupForSlot(catalog, "WALL");
  if (!wallGroup || !wallGroup.options.length) return null;
  return (
    <PanelSection title={t("doorFinish.title")}>
      <MaterialBrowser
        group={wallGroup}
        label={t("doorFinish.title")}
        variant="compact"
        value={value}
        onChoose={setDoorFinish}
        noneLabel={t("doorFinish.default")}
        noneOption={pickBySlot(catalog, selections, "DOOR")}
      />
    </PanelSection>
  );
}
