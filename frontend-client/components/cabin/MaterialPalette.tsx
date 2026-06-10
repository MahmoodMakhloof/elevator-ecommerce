"use client";

import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { swatchColor } from "@/lib/cabin/swatch";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface SwatchOption {
  id: string;
  name: string;
  nameAr?: string | null;
  swatchImage?: string | null;
}

function SwatchGrid({
  title,
  options,
  selectedId,
  onSelect,
}: {
  title: string;
  options: SwatchOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { locale } = useI18n();
  if (!options.length) return null;
  return (
    <div>
      <h4 className="mb-2 text-sm font-semibold text-foreground">{title}</h4>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {options.map((o) => {
          const selected = o.id === selectedId;
          const color = swatchColor(o);
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => onSelect(o.id)}
              aria-pressed={selected}
              className={cn(
                "group flex items-center gap-2 rounded-lg border p-2 text-start transition-all",
                selected
                  ? "border-primary ring-2 ring-primary/30 bg-primary/5"
                  : "border-border hover:border-primary/40 hover:bg-surface",
              )}
            >
              <span
                className="h-8 w-8 shrink-0 rounded-md border border-border-strong/40 bg-cover bg-center"
                style={
                  o.swatchImage
                    ? { backgroundImage: `url(${o.swatchImage})` }
                    : { backgroundColor: color }
                }
              />
              <span className="line-clamp-2 text-xs font-medium text-foreground">
                {locale === "ar" && o.nameAr ? o.nameAr : o.name}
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
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const wallMaterialId = useCabinDesignStore((s) => s.wallMaterialId);
  const ceilingMaterialId = useCabinDesignStore((s) => s.ceilingMaterialId);
  const floorOptionId = useCabinDesignStore((s) => s.floorOptionId);
  const doorStyleId = useCabinDesignStore((s) => s.doorStyleId);
  const setMaterial = useCabinDesignStore((s) => s.setMaterial);
  const setDoorStyle = useCabinDesignStore((s) => s.setDoorStyle);

  if (!catalog) return null;

  return (
    <div className="space-y-5">
      <SwatchGrid
        title={L("خامة الجدران", "Wall material")}
        options={catalog.wallMaterials}
        selectedId={wallMaterialId}
        onSelect={(id) => setMaterial("wall", id)}
      />
      <SwatchGrid
        title={L("السقف", "Ceiling")}
        options={catalog.ceilingMaterials}
        selectedId={ceilingMaterialId}
        onSelect={(id) => setMaterial("ceiling", id)}
      />
      <SwatchGrid
        title={L("الأرضية / الرخامة", "Floor / Marble")}
        options={catalog.floorOptions}
        selectedId={floorOptionId}
        onSelect={(id) => setMaterial("floor", id)}
      />
      <SwatchGrid
        title={L("نمط الباب", "Door style")}
        options={catalog.doorStyles}
        selectedId={doorStyleId}
        onSelect={(id) => setDoorStyle(id)}
      />
    </div>
  );
}
