"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CornerDownLeft, Keyboard, Layers, Palette, Search, Wand2, Zap } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { searchPalette, type PaletteEntry } from "@/lib/cabin/palette-search";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { resolveTheme, THEMES } from "@/lib/cabin/themes";
import type { CabinOption, CabinOptionGroup, CabinRenderSlot } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";
import { useStudioUiStore, type StudioTool, type StudioView } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { SwatchFace } from "../panels/OptionSwatchGrid";
import { fill, TOOLS } from "../tools";
import { useMakeCompliant } from "./CompliancePanel";
import { surpriseNow, useApplyTheme } from "./ThemesSection";

/** The tool that edits a group, by its render slot. */
export function toolForGroup(group: CabinOptionGroup, catalog: { groups: CabinOptionGroup[] } | null): StudioTool {
  const slots: Array<[Exclude<CabinRenderSlot, "NONE">, StudioTool]> = [
    ["WALL", "walls"],
    ["CEILING", "ceiling"],
    ["LIGHTING", "ceiling"],
    ["FLOOR", "floor"],
    ["DOOR", "doors"],
    ["COP", "cop"],
    ["HANDRAIL", "accessories"],
    ["MIRROR", "accessories"],
  ];
  for (const [slot, tool] of slots) if (groupForSlot(catalog, slot)?.id === group.id) return tool;
  return "accessories";
}

type Kind = "tool" | "view" | "style" | "option" | "action";
interface Item {
  kind: Kind;
  label: string;
  sub?: string;
  option?: CabinOption;
  run: () => void;
}

const VIEWS: Array<{ id: StudioView; label: StudioKey; pro?: boolean }> = [
  { id: "3d", label: "view.3d" },
  { id: "plan", label: "view.top" },
  { id: "front", label: "view.front" },
  { id: "side", label: "view.side" },
  { id: "split", label: "view.split", pro: true },
];

/**
 * Ctrl+K: one search box over every finish and part, the tools, the views,
 * the ready styles and the studio's actions. Choosing a finish opens its panel
 * and selects it (one undo step).
 */
export function CommandPalette({ onSave }: { onSave: () => void }) {
  const t = useStudioText();
  const { locale } = useI18n();
  const open = useStudioEaseStore((s) => s.paletteOpen);
  const setOpen = useStudioEaseStore((s) => s.setPaletteOpen);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const applyTheme = useApplyTheme();
  const fixAll = useMakeCompliant();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const entries = useMemo(() => {
    if (!open) return [];
    const ui = useStudioUiStore.getState;
    const out: Array<PaletteEntry<Item>> = [];
    const add = (id: string, rank: number, hay: string, item: Item) => out.push({ id, rank, haystack: hay, data: item });

    for (const tool of TOOLS.filter((d) => !d.pro || pro)) {
      const name = t(tool.label);
      add(`tool:${tool.id}`, 0, `${name} ${tool.id} ${t(tool.hint)}`, {
        kind: "tool",
        label: fill(t("palette.open"), { name }),
        run: () => ui().setTool(tool.id),
      });
    }
    for (const v of VIEWS.filter((v) => !v.pro || pro)) {
      add(`view:${v.id}`, 1, `${t(v.label)} ${v.id} view عرض`, { kind: "view", label: t(v.label), sub: t("studio.views"), run: () => ui().setView(v.id) });
    }
    for (const theme of THEMES) {
      add(`style:${theme.id}`, 1, `${theme.name.ar} ${theme.name.en} ${theme.blurb.ar} ${theme.blurb.en} style ستايل`, {
        kind: "style",
        label: theme.name[locale],
        sub: t("themes.title"),
        run: () => {
          const s = useCabinDesignStore.getState();
          if (!s.catalog) return;
          applyTheme(theme, resolveTheme(theme, { catalog: s.catalog, selections: s.selections, doors: s.doors, cop: s.cop }));
        },
      });
    }
    add("style:surprise", 1, `${t("themes.surprise")} فاجئني surprise random`, {
      kind: "style",
      label: t("themes.surprise"),
      sub: t("themes.surpriseHint"),
      run: () => {
        const r = surpriseNow();
        if (r) applyTheme(r.theme, r);
      },
    });
    for (const group of catalog?.groups ?? []) {
      const gName = locale === "ar" ? group.nameAr || group.name : group.name;
      const tool = toolForGroup(group, catalog);
      for (const option of group.options) {
        const name = locale === "ar" ? option.nameAr || option.name : option.name;
        const tags = Array.isArray(option.specs?.tags) ? (option.specs!.tags as string[]).join(" ") : "";
        add(`option:${option.id}`, 2, `${option.name} ${option.nameAr ?? ""} ${option.code} ${group.name} ${group.nameAr ?? ""} ${tags}`, {
          kind: "option",
          label: name,
          sub: gName,
          option,
          run: () => {
            const s = useCabinDesignStore.getState();
            ui().setTool(tool);
            if (!(s.selections[group.id] ?? []).includes(option.id)) s.toggleOption(group.id, option.id);
            toast(fill(t("palette.applied"), { name }), { position: "bottom-center" });
          },
        });
      }
    }
    const action = (id: string, label: string, hay: string, run: () => void) =>
      add(`action:${id}`, 1, `${label} ${hay}`, { kind: "action", label, sub: t("palette.actions"), run });
    const store = useCabinDesignStore.getState;
    action("undo", t("action.undo"), "undo تراجع ctrl z", () => store().undo());
    action("redo", t("action.redo"), "redo إعادة", () => store().redo());
    action("save", t("action.save"), "save حفظ ctrl s", onSave);
    action("comply", t("comp.fixAll"), "compliance accessible مطابقة en 81-70", fixAll);
    action("compare", t("compare.title"), "compare diff مقارنة", () => useStudioEaseStore.getState().setCompareOpen(true));
    action("keys", t("keys.title"), "shortcuts keyboard اختصارات ?", () => useStudioEaseStore.getState().setShortcutsOpen(true));
    action("measure", t("plan.measure"), "measure dimensions مقاسات plan", () => {
      ui().setView("plan");
      useStudioEaseStore.getState().setMeasure(true);
    });
    action("tour", t("keys.tour"), "tour help جولة مساعدة", () => useStudioEaseStore.getState().startTour());
    return out;
  }, [open, catalog, pro, locale, t, applyTheme, fixAll, onSave]);

  const results = useMemo(() => searchPalette(entries, query, 50), [entries, query]);
  const current = Math.min(active, Math.max(0, results.length - 1));

  const close = () => {
    setOpen(false);
    setQuery("");
    setActive(0);
  };
  const run = (item: Item) => {
    close();
    // Let the dialog close (and hand focus back) before the action moves things around.
    setTimeout(item.run, 0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (current + (e.key === "ArrowDown" ? 1 : -1) + results.length) % Math.max(1, results.length);
      setActive(next);
      list.current?.querySelectorAll<HTMLElement>("[role=option]")[next]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = results[current];
      if (item) run(item.data);
    }
  };

  const icon = (kind: Kind) => {
    const Icon = kind === "tool" ? Layers : kind === "view" ? Search : kind === "style" ? Palette : kind === "action" ? Zap : Wand2;
    return <Icon className="size-4 text-muted-foreground" aria-hidden />;
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
      <DialogContent className="top-[12%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 data-[state=open]:slide-in-from-top-[10%] max-sm:w-[calc(100%-1.5rem)]">
        <DialogTitle className="sr-only">{t("palette.title")}</DialogTitle>
        <DialogDescription className="sr-only">{t("palette.hint")}</DialogDescription>
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls="studio-palette-list"
            aria-activedescendant={results[current] ? `palette-${current}` : undefined}
            aria-label={t("palette.title")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder={t("palette.placeholder")}
            style={{ outline: "none", boxShadow: "none" }}
            className="h-12 flex-1 border-0 bg-transparent pe-8 text-sm placeholder:text-muted-foreground focus:ring-0 focus-visible:ring-0"
          />
        </div>
        <ul id="studio-palette-list" ref={list} role="listbox" aria-label={t("palette.title")} className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">{t("palette.empty")}</li>}
          {results.map((r, i) => {
            const item = r.data;
            const on = i === current;
            return (
              <li
                key={r.id}
                id={`palette-${i}`}
                role="option"
                aria-selected={on}
                onMouseMove={() => setActive(i)}
                onClick={() => run(item)}
                className={cn("flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm", on ? "bg-accent text-foreground" : "text-foreground/90")}
              >
                {item.option ? <SwatchFace option={item.option} className="block size-6 shrink-0 rounded border border-border-strong/60" /> : <span className="flex size-6 shrink-0 items-center justify-center">{icon(item.kind)}</span>}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.sub && <span className="max-w-[40%] shrink-0 truncate text-[11px] text-muted-foreground">{item.sub}</span>}
                {on && <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground rtl:-scale-x-100" aria-hidden />}
              </li>
            );
          })}
        </ul>
        <p className="flex items-center gap-1.5 border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
          <Keyboard className="size-3" aria-hidden />
          {t("palette.hint")}
        </p>
      </DialogContent>
    </Dialog>
  );
}
