"use client";

/**
 * Factory «تم الشحن» on a cabin order: optional shipping note (carrier, driver
 * phone…) and expected arrival, sent with the SHIPPED status
 * (PATCH /cabin/manufacturer/orders/:id/status { status, shippingNote?, shippingEta? }).
 * The customer reads both on the order page and in the shipping notice.
 */
import * as React from "react";
import { Loader2 } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { useV10 } from "@/lib/i18n/v10";

const today = () => new Date().toISOString().slice(0, 10);

export function ShipCabinDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  confirmLabel: React.ReactNode;
  onConfirm: (shipping: { shippingNote?: string; shippingEta?: string }) => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const c = useV10();
  const [note, setNote] = React.useState("");
  const [eta, setEta] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const noteId = React.useId();
  const etaId = React.useId();
  React.useEffect(() => {
    if (open) {
      setNote("");
      setEta("");
    }
  }, [open]);

  const send = async () => {
    setBusy(true);
    try {
      await onConfirm({ ...(note.trim() ? { shippingNote: note.trim().slice(0, 1000) } : {}), ...(eta ? { shippingEta: eta } : {}) });
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent dir={locale === "ar" ? "rtl" : "ltr"} data-testid="ship-cabin-dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor={noteId}>
            {c.ship.note} <span className="font-normal text-muted-foreground">({c.common.optional})</span>
          </Label>
          <Textarea id={noteId} rows={3} maxLength={1000} value={note} placeholder={c.ship.notePlaceholder} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={etaId}>
            {c.ship.eta} <span className="font-normal text-muted-foreground">({c.common.optional})</span>
          </Label>
          <Input id={etaId} type="date" dir="ltr" min={today()} value={eta} onChange={(e) => setEta(e.target.value)} className="tabular-nums" />
          <p className="m-0 text-xs text-muted-foreground">{c.ship.hint}</p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t.ui.cancel}
          </Button>
          <Button type="button" variant="electric" onClick={() => void send()} disabled={busy} aria-busy={busy}>
            {busy && <Loader2 aria-hidden className="size-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
