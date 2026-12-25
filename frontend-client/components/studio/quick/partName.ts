"use client";

import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";

/** What people call a part of the cabin: «الجدار الخلفي», «الباب 2», «السقف». */
export function usePartName(): (key: string) => string {
  const t = useStudioText();
  const doors = useCabinDesignStore((s) => s.doors);
  return (key) => {
    if (key.startsWith("WALL:")) return t(`walls.name.${key.slice(5)}` as StudioKey);
    if (key.startsWith("DOOR:")) {
      const i = doors.findIndex((d) => d.id === key.slice(5));
      return doors.length > 1 && i >= 0 ? `${t("quick.part.DOOR")} ${i + 1}` : t("quick.part.DOOR");
    }
    if (key === "CEILING") return t("tool.ceiling");
    if (key === "FLOOR") return t("tool.floor");
    if (key === "COP") return t("tool.cop");
    return t(`quick.part.${key}` as StudioKey);
  };
}
