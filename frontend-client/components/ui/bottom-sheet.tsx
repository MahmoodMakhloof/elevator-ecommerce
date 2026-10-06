"use client";
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Bottom sheet on phones, centred dialog from md up. Filters, sorts, pickers. */
export function BottomSheet({ open, onOpenChange, title, children, footer, closeLabel }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; closeLabel: string;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy/50" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[85svh] flex-col rounded-t-lg border border-border bg-card text-card-foreground shadow-lg outline-none",
            "md:inset-x-auto md:bottom-auto md:start-1/2 md:top-1/2 md:w-full md:max-w-lg md:-translate-y-1/2 md:rounded-lg md:ltr:-translate-x-1/2 md:rtl:translate-x-1/2",
          )}
        >
          <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-border-strong md:hidden" aria-hidden />
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <DialogPrimitive.Title className="min-w-0 text-h3">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close className="inline-flex h-11 w-11 items-center justify-center rounded text-muted-foreground hover:bg-muted" aria-label={closeLabel}><X className="h-5 w-5" /></DialogPrimitive.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? <div className="border-t border-border px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
