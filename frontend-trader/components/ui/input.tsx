import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Token input. Set `aria-invalid` to show the error state. Numbers, emails,
 * phones and URLs stay LTR inside RTL layouts via `dir="ltr"` when you pass it.
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-10 w-full min-w-0 rounded border border-input bg-card px-3.5 py-2 text-base text-foreground shadow-xs transition-[border-color,box-shadow] duration-150 outline-none selection:bg-primary/20 placeholder:text-muted-foreground file:me-3 file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground disabled:cursor-not-allowed disabled:opacity-60 md:text-sm",
        "focus-visible:border-electric/50 focus-visible:ring-2 focus-visible:ring-ring/40",
        "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
        className
      )}
      {...props}
    />
  );
}

export { Input };
