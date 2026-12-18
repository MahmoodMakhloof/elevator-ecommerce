"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    // Paint the error border from the prop itself so it never depends on
    // attribute-variant ordering (W-11).
    const invalid = props["aria-invalid"] === true || props["aria-invalid"] === "true";
    return (
      <input
        type={type}
        className={cn(
          "flex h-12 w-full rounded border-[1.5px] border-input bg-card px-3 py-2 text-[15px] text-foreground transition-colors duration-200 placeholder:text-text-faint focus-visible:outline-none focus-visible:border-action focus-visible:ring-2 focus-visible:ring-action/25 aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:opacity-60",
          invalid && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/25",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };

