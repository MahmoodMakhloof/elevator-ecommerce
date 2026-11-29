"use client";

import Link from "next/link";
import { Check, Download, FolderHeart, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { postToApp, useInMontraApp } from "@/lib/studio/app-bridge";
import type { GateReason } from "./useStudioActions";

const BENEFITS: Array<{ reason: GateReason; icon: typeof Check; key: StudioKey }> = [
  { reason: "save", icon: FolderHeart, key: "gate.benefit.save" },
  { reason: "share", icon: Share2, key: "gate.benefit.share" },
  { reason: "export", icon: Download, key: "gate.benefit.export" },
];


/**
 * Shown when a signed-out visitor tries to save, share or export. Designing
 * stays open to everyone; this only asks for a free account for what needs one.
 */
export function AuthGateDialog({
  open,
  reason,
  onClose,
  backTo = "/studio",
}: {
  open: boolean;
  reason: GateReason;
  onClose: () => void;
  /** Where sign-in and sign-up send the visitor back to. The design itself is kept in local storage. */
  backTo?: string;
}) {
  const t = useStudioText();
  const BACK_TO = encodeURIComponent(backTo);
  // In the Montra app the sign-in is native (lib/studio/app-bridge.ts).
  const inApp = useInMontraApp();
  const askApp = () => {
    onClose();
    postToApp({ type: "auth-required" });
  };
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t(`gate.title.${reason}` as StudioKey)}</DialogTitle>
          <DialogDescription>{t("gate.subtitle")}</DialogDescription>
        </DialogHeader>

        <ul className="space-y-2.5">
          {BENEFITS.map(({ reason: r, icon: Icon, key }) => (
            <li
              key={r}
              className={
                r === reason
                  ? "flex items-center gap-3 rounded-lg border border-electric/30 bg-electric/5 p-3 text-sm font-medium text-foreground"
                  : "flex items-center gap-3 rounded-lg border border-border bg-surface p-3 text-sm text-foreground"
              }
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-card text-electric ring-1 ring-border">
                <Icon className="size-4" aria-hidden />
              </span>
              {t(key)}
            </li>
          ))}
        </ul>

        <p className="text-xs text-muted-foreground">{t("gate.keep")}</p>

        {inApp ? (
          <DialogFooter>
            <Button variant="outline" onClick={askApp}>
              {t("gate.signIn")}
            </Button>
            <Button variant="electric" onClick={askApp}>
              {t("gate.register")}
            </Button>
          </DialogFooter>
        ) : (
          <DialogFooter>
            <Button variant="outline" asChild>
              <Link href={`/login?redirect=${BACK_TO}`} onClick={onClose}>
                {t("gate.signIn")}
              </Link>
            </Button>
            <Button variant="electric" asChild>
              <Link href={`/register?redirect=${BACK_TO}`} onClick={onClose}>
                {t("gate.register")}
              </Link>
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
