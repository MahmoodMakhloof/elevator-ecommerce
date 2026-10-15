"use client";

import { History } from "lucide-react";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import type { CabinOptionGroup } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";
import { cn } from "@/lib/utils";
import { SwatchFace } from "../panels/OptionSwatchGrid";
import { useLocalizedName } from "../panels/shared";

/**
 * "Recently used": the finishes of this group the customer picked lately, as a
 * row of small swatches on top of the picker. Controlled pickers (a per-wall,
 * door or skirting finish) pass `onChoose`; otherwise a tap selects the option
 * in the group. Hidden when there is nothing recent besides the current pick.
 */
export function RecentFinishes({
  group,
  value,
  onChoose,
}: {
  group: CabinOptionGroup;
  value?: string | null;
  onChoose?: (optionId: string | null) => void;
}) {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const recent = useStudioEaseStore((s) => s.recent);
  const stored = useCabinDesignStore((s) => s.selections[group.id]);
  const toggleOption = useCabinDesignStore((s) => s.toggleOption);
  const chosen = onChoose ? (value ? [value] : []) : (stored ?? []);
  const options = recent
    .map((id) => group.options.find((o) => o.id === id))
    .filter((o): o is NonNullable<typeof o> => !!o)
    .slice(0, 6);
  if (!options.length || options.every((o) => chosen.includes(o.id))) return null;

  const pick = (id: string) => {
    if (chosen.includes(id)) return;
    if (onChoose) onChoose(id);
    else toggleOption(group.id, id);
  };

  return (
    <div data-recent-finishes className="flex items-center gap-2">
      <span className="flex shrink-0 items-center gap-1 text-[10px] font-medium text-muted-foreground">
        <History className="size-3" aria-hidden />
        {t("recent.title")}
      </span>
      <ul className="flex min-w-0 gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none]">
        {options.map((o) => {
          const on = chosen.includes(o.id);
          const name = nameOf(o);
          return (
            <li key={o.id} className="shrink-0">
              <button
                type="button"
                aria-label={`${t("recent.title")}: ${name}`}
                aria-pressed={on}
                title={name}
                onClick={() => pick(o.id)}
                className={cn("block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring", on && "ring-2 ring-ring ring-offset-1 ring-offset-card")}
              >
                <SwatchFace option={o} className="block size-7 rounded-md border border-border-strong/60" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
