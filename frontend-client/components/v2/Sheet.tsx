"use client";

/**
 * v2 sheet (docs/DESIGN_PREMIUM.md ق٢ layer 3): a bottom sheet on phones
 * (radius 24 on top, a grab handle, enters from below in 300ms) and a
 * centred panel of the same surface from sm up. Built on the Radix dialog so
 * focus is trapped, Escape closes, and it is announced as a dialog.
 */
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  hideTitle = false,
  closeLabel,
  children,
  footer,
  className,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** The title stays for screen readers but the content draws its own heading. */
  hideTitle?: boolean;
  closeLabel: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  wide?: boolean;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="v2-fade fixed inset-0 z-[60] bg-ink/55" />
        <DialogPrimitive.Content
          data-v2
          className={cn(
            "fixed inset-x-0 bottom-0 z-[61] flex max-h-[92dvh] flex-col rounded-t-sheet bg-card text-card-foreground shadow-3 outline-none",
            "v2-sheet-r sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-48px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-sheet",
            wide ? "sm:max-w-xl" : "sm:max-w-md",
            className,
          )}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <span aria-hidden className="mx-auto mt-3 h-[5px] w-10 shrink-0 rounded-full bg-border-strong sm:hidden" />
          <div className={cn("flex items-start gap-3 px-5 pt-3 sm:pt-5", hideTitle && "sr-only")}>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <DialogPrimitive.Title className="text-[22px] font-bold leading-[1.35]">{title}</DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="text-sm leading-relaxed text-muted-foreground">{description}</DialogPrimitive.Description>
              ) : null}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4">{children}</div>
          {footer ? <div className="shrink-0 border-t border-divider px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3">{footer}</div> : null}
          <DialogPrimitive.Close
            aria-label={closeLabel}
            className="focus-ring absolute end-2 top-2 grid size-11 place-items-center rounded-md text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" strokeWidth={1.75} />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
