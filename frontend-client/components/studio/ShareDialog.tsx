"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Link2, Link2Off, Loader2 } from "lucide-react";
import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { whatsappShareHref } from "@/lib/cabin/saved-designs";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { fill } from "./tools";
import type { SharedLink } from "./useStudioActions";

/** Studio notices sit bottom-centre, clear of the top bar. */
const AT = { position: "bottom-center" } as const;

/** Copies `text`; falls back to the selected field when the Clipboard API is refused. */
async function copyText(text: string, field: HTMLInputElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!field) return false;
    field.focus();
    field.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

/**
 * A design's share link: copy it, send it on WhatsApp, or turn it off. Anyone
 * with the link sees the cabin read-only, with no price and no owner.
 */
export function ShareDialog({
  link,
  onClose,
  onStopped,
}: {
  /** The link on show; null keeps the dialog closed. */
  link: SharedLink | null;
  onClose: () => void;
  /** Sharing was turned off for `designId`. */
  onStopped?: (designId: string) => void;
}) {
  const t = useStudioText();
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [stopping, setStopping] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [link?.url]);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  const copy = async () => {
    if (!link) return;
    if (await copyText(link.url, field.current)) {
      setCopied(true);
      toast.success(t("share.copied"), AT);
    } else {
      toast.error(t("share.copyFailed"), AT);
    }
  };

  const stop = async () => {
    if (!link) return;
    setStopping(true);
    try {
      await apiClient.unshareCabinDesign(link.designId);
      toast.success(t("share.stopped"), AT);
      onStopped?.(link.designId);
      onClose();
    } catch {
      toast.error(t("share.stopFailed"), AT);
    } finally {
      setStopping(false);
    }
  };

  return (
    <Dialog open={!!link} onOpenChange={(v) => !v && !stopping && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-md bg-electric/10 text-electric">
              <Link2 className="size-4" aria-hidden />
            </span>
            {t("share.title")}
          </DialogTitle>
          <DialogDescription>{t("share.description")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <label htmlFor="studio-share-url" className="text-xs font-medium text-muted-foreground">
            {t("share.link")}
          </label>
          <div className="flex items-stretch gap-2">
            <input
              id="studio-share-url"
              ref={field}
              readOnly
              dir="ltr"
              value={link?.url ?? ""}
              onFocus={(e) => e.currentTarget.select()}
              className="h-10 min-w-0 flex-1 rounded-md border border-border bg-surface px-3 font-mono text-[13px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button variant={copied ? "success" : "electric"} onClick={() => void copy()} className="h-10 shrink-0">
              {copied ? <Check /> : <Copy />}
              {copied ? t("share.copied") : t("share.copy")}
            </Button>
          </div>
        </div>

        <Button variant="outline" asChild className="h-10 w-full">
          <a
            href={link ? whatsappShareHref(fill(t("share.whatsappText"), { url: link.url })) : undefined}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsAppIcon className="size-4 text-success" />
            {t("share.whatsapp")}
          </a>
        </Button>

        <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">{t("share.stopHint")}</p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void stop()}
            disabled={stopping}
            className="shrink-0 self-start text-destructive hover:bg-destructive-soft hover:text-destructive sm:self-auto"
          >
            {stopping ? <Loader2 className="animate-spin" /> : <Link2Off />}
            {t("share.stop")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
