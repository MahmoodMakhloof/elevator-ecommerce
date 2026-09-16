"use client";

import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { materialAppearance } from "@/lib/cabin/materials";
import { swatchColor } from "@/lib/cabin/swatch";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CabinOptionGroup } from "@/lib/cabin/types";

/**
 * Every choice in the standard catalog, rendered straight from the groups the
 * server sends. Nothing here is hardcoded to walls or floors, so the day the
 * platform adds handrails or lighting this page shows them with no code change.
 */
function OptionGroupGrid({ group }: { group: CabinOptionGroup }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const selected = useCabinDesignStore((s) => s.selections[group.id]) ?? [];
  const toggleOption = useCabinDesignStore((s) => s.toggleOption);

  if (!group.options.length) return null;

  return (
    <div>
      <div className="mb-2 flex items-baseline gap-2">
        <h4 className="text-sm font-semibold text-foreground">
          {locale === "ar" && group.nameAr ? group.nameAr : group.name}
        </h4>
        {group.selectionMode === "MULTI" && (
          <span className="text-xs text-muted-foreground">
            {L("اختر اللي تحبه", "pick any")}
          </span>
        )}
        {group.isRequired && selected.length === 0 && (
          <span className="text-xs font-medium text-destructive">
            {L("مطلوب", "required")}
          </span>
        )}
      </div>

      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
        role={group.selectionMode === "SINGLE" ? "radiogroup" : "group"}
        aria-label={group.name}
      >
        {group.options.map((option) => {
          const on = selected.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => toggleOption(group.id, option.id)}
              role={group.selectionMode === "SINGLE" ? "radio" : undefined}
              aria-checked={group.selectionMode === "SINGLE" ? on : undefined}
              aria-pressed={group.selectionMode === "MULTI" ? on : undefined}
              className={cn(
                "group flex flex-col items-stretch gap-2 rounded-xl border p-2 text-start transition-all",
                on
                  ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                  : "border-border hover:border-primary/40 hover:bg-surface",
              )}
            >
              <span
                className="h-20 w-full shrink-0 rounded-md border border-border-strong/40 bg-cover bg-center"
                style={
                  option.image || materialAppearance(option).texture
                    ? {
                        backgroundImage: `url(${option.image || materialAppearance(option).texture})`,
                        backgroundColor: materialAppearance(option).color,
                        backgroundBlendMode: option.image
                          ? undefined
                          : "multiply",
                      }
                    : { backgroundColor: swatchColor(option) }
                }
              />
              <span className="line-clamp-2 text-xs font-medium text-foreground">
                {locale === "ar" && option.nameAr ? option.nameAr : option.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MaterialPalette() {
  const { locale } = useI18n();
  const catalog = useCabinDesignStore((s) => s.catalog);
  const selections = useCabinDesignStore((s) => s.selections);
  if (!catalog) return null;

  return (
    <div className="space-y-3">
      {catalog.groups.map((group, index) => (
        <details
          key={group.id}
          open={index === 0}
          className="rounded-xl border border-border p-3"
        >
          <summary className="mb-3 cursor-pointer text-sm font-medium">
            {group.nameAr && locale === "ar" ? group.nameAr : group.name}
            <span className="ms-2 text-xs font-normal text-muted-foreground">
              {group.options
                .filter((o) => selections[group.id]?.includes(o.id))
                .map((o) => (locale === "ar" && o.nameAr ? o.nameAr : o.name))
                .join(" · ")}
            </span>
          </summary>
          <OptionGroupGrid group={group} />
        </details>
      ))}
    </div>
  );
}
