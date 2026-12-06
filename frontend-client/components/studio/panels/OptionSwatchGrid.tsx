"use client";

import {
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Ban, Check, Star } from "lucide-react";
import { appearanceOf } from "@/lib/cabin/appearance";
import { ceilingPatternSvg } from "@/lib/cabin/ceiling-patterns";
import { useProceduralSwatch } from "@/lib/cabin/materials-gen/browser";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import type { CabinOption, CabinOptionGroup } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { cn } from "@/lib/utils";
import { rovingRadioKeyDown, rovingTabIndex, useLocalizedName } from "./shared";

/**
 * How a finish looks as a flat chip: the photo when the option has one, else
 * its appearance — colour, a brushed-metal sheen for METAL, and the texture
 * image multiplied over the colour. These are material colours (product data),
 * not chrome, so they are drawn as-is.
 */
export function swatchBackground(
  option: CabinOption,
  generatedUrl?: string | null,
): CSSProperties {
  if (option.image) {
    return {
      backgroundImage: `url("${option.image}")`,
      backgroundSize: "cover",
      backgroundPosition: "center",
    };
  }
  const a = appearanceOf(option);
  if (a.ceilingPattern) {
    // The design itself: cut-outs over the panel finish, lit or dark behind.
    const svg = ceilingPatternSvg(a.ceilingPattern.id, {
      panel: a.color,
      hole: a.ceilingPattern.lit ? "#fff4d6" : "#1d2024",
      size: 128,
    });
    return {
      backgroundColor: a.color,
      backgroundImage: `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`,
      backgroundSize: "cover",
      backgroundPosition: "center",
    };
  }
  if (generatedUrl) {
    return {
      backgroundColor: a.color,
      backgroundImage: `url("${generatedUrl}")`,
      backgroundSize: "cover",
      backgroundPosition: "center",
    };
  }
  const layers: string[] = [];
  const blends: string[] = [];
  if (a.finish === "METAL") {
    layers.push(
      "linear-gradient(135deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 38%, rgba(0,0,0,0.16) 58%, rgba(255,255,255,0.32) 82%, rgba(0,0,0,0.08) 100%)",
    );
    blends.push("normal");
  } else if (a.finish === "GLASS") {
    layers.push(
      "linear-gradient(120deg, rgba(255,255,255,0.5), rgba(255,255,255,0) 45%)",
    );
    blends.push("normal");
  }
  if (a.texture) {
    layers.push(`url("${a.texture}")`);
    blends.push("multiply");
  }
  return {
    backgroundColor: a.color,
    backgroundImage: layers.length ? layers.join(", ") : undefined,
    backgroundSize: layers.length
      ? layers
          .map((l) => (l.startsWith("url") ? "cover" : "100% 100%"))
          .join(", ")
      : undefined,
    backgroundPosition: "center",
    backgroundBlendMode: blends.length ? blends.join(", ") : undefined,
  };
}

/** A swatch face: the flat look at once, the generated material once it is ready. */
export function SwatchFace({
  option,
  className,
  children,
}: {
  option: CabinOption;
  className?: string;
  children?: ReactNode;
}) {
  const a = appearanceOf(option);
  const url = useProceduralSwatch(
    option.image || a.ceilingPattern ? undefined : a.procedural,
  );
  return (
    <span
      aria-hidden
      className={className}
      style={swatchBackground(option, url)}
    >
      {children}
    </span>
  );
}

const FINISH_KEYS = new Set([
  "METAL",
  "WOOD",
  "STONE",
  "GLASS",
  "PAINT",
  "LAMINATE",
  "FABRIC",
]);

/**
 * Pro's read-only spec line: finish · #hex (· thickness when the catalog
 * carries one). The finish word follows the page direction; the hex and the
 * measurement are isolated LTR runs so Arabic never reorders them.
 */
function SpecLine({ option }: { option: CabinOption }) {
  const t = useStudioText();
  const a = appearanceOf(option);
  const finish = FINISH_KEYS.has(a.finish)
    ? t(`finish.${a.finish}` as StudioKey)
    : a.finish.charAt(0) + a.finish.slice(1).toLowerCase();
  const thickness = option.specs?.thicknessMm;
  return (
    <span className="mt-0.5 block truncate text-[10px] leading-tight text-muted-foreground">
      {finish} · <bdi dir="ltr">{a.color.toUpperCase()}</bdi>
      {typeof thickness === "number" && Number.isFinite(thickness) && (
        <>
          {" · "}
          <bdi dir="ltr">
            {thickness} {t("unit.mm")}
          </bdi>
        </>
      )}
    </span>
  );
}

export interface OptionSwatchGridProps {
  group: CabinOptionGroup;
  variant: "large" | "compact";
  /** Pro: the finish · colour spec line under each name. */
  detail?: boolean;
  /** The grid's accessible name when the section shows something other than the group's name. */
  label?: string;
  className?: string;
  /** Show only these options (the material browser's filtered page), in this order. */
  visibleIds?: string[];
  /** A star on each swatch to keep it among the visitor's favourites. */
  favorites?: {
    has: (optionId: string) => boolean;
    toggle: (optionId: string) => void;
  };
  /**
   * Controlled single choice (a per-wall, door or skirting finish): `value` is
   * the chosen id (null = the leading "none" tile) and `onChoose` replaces the
   * store's selection. Picks never touch the group's own selection.
   */
  onChoose?: (optionId: string | null) => void;
  value?: string | null;
  /** The leading tile's name in controlled mode ("Main finish"…). */
  noneLabel?: string;
  /** The leading tile shows this option's face instead of the "none" glyph (what it falls back to). */
  noneOption?: CabinOption;
}

/**
 * One option group as a grid of swatches. SINGLE groups are a radiogroup
 * (arrow keys move and select, roving tab stop); MULTI groups are checkboxes.
 * Each swatch's accessible name is exactly the localized option name.
 * A SINGLE group that is not required adds a leading "None" choice.
 */
export function OptionSwatchGrid({
  group,
  variant,
  detail = false,
  label,
  className,
  visibleIds,
  favorites,
  onChoose,
  value,
  noneLabel,
  noneOption,
}: OptionSwatchGridProps) {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const selected = useCabinDesignStore((s) => s.selections[group.id]);
  const toggleOption = useCabinDesignStore((s) => s.toggleOption);
  const listRef = useRef<HTMLDivElement>(null);

  const controlled = !!onChoose;
  const chosen = controlled ? (value ? [value] : []) : (selected ?? []);
  const single = controlled || group.selectionMode === "SINGLE";
  const withNone = controlled || (single && !group.isRequired);
  const large = variant === "large";

  if (!group.options.length) {
    return <p className="text-xs text-muted-foreground">{t("swatch.empty")}</p>;
  }

  /** Radio semantics: clicking the None tile deselects; clicking an option selects it (never toggles off). */
  const choose = (optionId: string | null) => {
    if (onChoose) {
      if ((optionId ?? null) !== (value ?? null)) onChoose(optionId);
      return;
    }
    if (!single) {
      if (optionId) toggleOption(group.id, optionId);
      return;
    }
    const current = chosen[0];
    if (optionId === null) {
      if (current) toggleOption(group.id, current); // an optional group's re-tap clears it
      return;
    }
    if (current !== optionId) toggleOption(group.id, optionId);
  };

  const shown = visibleIds ?? group.options.map((o) => o.id);
  const ids: Array<string | null> = [...(withNone ? [null] : []), ...shown];
  /** The checked radio, or -1 (then ArrowRight lands on the first). */
  const checkedIndex = ids.findIndex((id) =>
    id === null ? chosen.length === 0 : chosen.includes(id),
  );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (single)
      rovingRadioKeyDown(e, ids.length, checkedIndex, (i) => choose(ids[i]));
  };

  const tile = (id: string | null, index: number) => {
    const option = id ? group.options.find((o) => o.id === id)! : null;
    const on = id === null ? chosen.length === 0 : chosen.includes(id);
    const name = option ? nameOf(option) : (noneLabel ?? t("swatch.none"));
    const starred = !!(option && favorites?.has(option.id));
    const star = option && favorites && (
      <button
        type="button"
        onClick={() => favorites.toggle(option.id)}
        aria-pressed={starred}
        aria-label={`${t(starred ? "browser.unfavorite" : "browser.favorite")}: ${name}`}
        className={cn(
          "absolute start-2 top-2 flex size-6 items-center justify-center rounded-full bg-card/85 text-muted-foreground shadow-xs outline-none transition-opacity after:absolute after:-inset-2.5 focus-visible:ring-2 focus-visible:ring-ring",
          starred
            ? "text-warning opacity-100"
            : // Touch screens have no hover: the star stays visible there (a hidden button would still catch taps).
              "opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 [@media(pointer:coarse)]:opacity-100",
        )}
      >
        <Star
          className="size-3.5"
          strokeWidth={2}
          fill={starred ? "currentColor" : "none"}
        />
      </button>
    );
    return (
      <div key={id ?? "none"} className="group/tile relative min-w-0">
        <button
          type="button"
          data-swatch
          role={single ? "radio" : "checkbox"}
          aria-checked={on}
          aria-label={name}
          tabIndex={single ? rovingTabIndex(index, checkedIndex) : 0}
          onClick={() => choose(id)}
          className={cn(
            "group/sw flex w-full min-w-0 flex-col gap-1.5 rounded-lg p-1 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            // Phones: at least a 44px target per tile, a clearer selected wash.
            "max-lg:min-h-11 max-lg:p-1.5",
            on ? "bg-accent/60 max-lg:bg-accent" : "hover:bg-muted",
          )}
        >
          {(() => {
            const faceClass = cn(
              "relative block w-full overflow-hidden rounded-md border border-border-strong/60 transition-shadow",
              large ? "aspect-[4/3]" : "aspect-square",
              on && "ring-2 ring-ring ring-offset-2 ring-offset-card",
            );
            const check = on && (
              <span className="absolute end-1 top-1 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs max-lg:size-5">
                <Check className="size-3 max-lg:size-3.5" strokeWidth={3} />
              </span>
            );
            return option || noneOption ? (
              <SwatchFace option={(option ?? noneOption)!} className={faceClass}>
                {check}
              </SwatchFace>
            ) : (
              <span aria-hidden className={faceClass}>
                <span className="flex size-full items-center justify-center bg-muted text-muted-foreground">
                  <Ban
                    className={large ? "size-6" : "size-4"}
                    strokeWidth={1.5}
                  />
                </span>
                {check}
              </span>
            );
          })()}
          <span aria-hidden className="block px-0.5">
            <span
              className={cn(
                "line-clamp-2 font-medium leading-snug",
                large ? "text-xs" : "text-[11px] max-lg:text-xs",
                on ? "text-foreground" : "text-foreground/85",
              )}
            >
              {name}
            </span>
            {detail && option && <SpecLine option={option} />}
          </span>
        </button>
        {star}
      </div>
    );
  };

  return (
    <div
      ref={listRef}
      role={single ? "radiogroup" : "group"}
      aria-label={label ?? nameOf(group)}
      onKeyDown={onKeyDown}
      className={cn(
        "grid gap-1.5 max-lg:gap-2",
        large
          ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-2"
          : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-3",
        className,
      )}
    >
      {ids.map(tile)}
    </div>
  );
}
