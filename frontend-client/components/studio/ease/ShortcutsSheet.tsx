"use client";

import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";

/** «اختصارات»: every keyboard shortcut the studio answers. */
export function ShortcutsSheet() {
  const t = useStudioText();
  const open = useStudioEaseStore((s) => s.shortcutsOpen);
  const setOpen = useStudioEaseStore((s) => s.setShortcutsOpen);
  const startTour = useStudioEaseStore((s) => s.startTour);
  const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

  const rows: Array<[string[][], StudioKey]> = [
    [[["?"]], "keys.help"],
    [[[mod, "K"]], "keys.palette"],
    [[["1"], ["2"], ["3"], ["4"], ["5"]], "keys.views"],
    [[["W"]], "keys.walk"],
    [[[mod, "S"]], "keys.save"],
    [[[mod, "D"]], "keys.duplicate"],
    [[[mod, "Z"]], "keys.undo"],
    [[[mod, "Shift", "Z"]], "keys.redo"],
    [[["←"], ["→"], ["↑"], ["↓"]], "keys.planMove"],
    [[["Shift", "←"], ["Alt", "←"]], "keys.planFine"],
    [[["Delete"]], "keys.planDelete"],
  ];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md max-sm:w-[calc(100%-1.5rem)]">
        <DialogHeader>
          <DialogTitle>{t("keys.title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("keys.help")}</DialogDescription>
        </DialogHeader>
        <dl className="divide-y divide-border">
          {rows.map(([combos, label]) => (
            <div key={label} className="flex items-center justify-between gap-3 py-2">
              <dt className="text-xs text-foreground">{t(label)}</dt>
              <dd className="flex shrink-0 flex-wrap justify-end gap-1" dir="ltr">
                {combos.map((keys, i) => (
                  <span key={i} className="flex items-center gap-0.5">
                    {keys.map((k) => (
                      <kbd key={k} className="min-w-6 rounded border border-border-strong bg-muted px-1.5 py-0.5 text-center font-mono text-[10px] font-semibold text-foreground shadow-xs">
                        {k}
                      </kbd>
                    ))}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => {
            setOpen(false);
            startTour();
          }}
        >
          <Compass aria-hidden />
          {t("keys.tour")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
