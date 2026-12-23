"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "press inline-flex items-center justify-center gap-2 whitespace-nowrap rounded text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0 [&_svg]:size-4",
  {
    variants: {
      variant: {
        // v2: action blue fill, no shadow (borders carry structure).
        default:
          "bg-action text-action-foreground hover:bg-action-hover",
        electric:
          "bg-action text-action-foreground hover:bg-action-hover",
        // Navy fill (selected chips, PRO surfaces).
        ink:
          "bg-ink text-ink-foreground hover:bg-ink-2",
        secondary:
          "bg-secondary text-secondary-foreground border border-border hover:bg-muted",
        // v2 secondary button: 1.5px #C9D1DE on white, ink text.
        outline:
          "border-[1.5px] border-border-strong bg-card text-foreground hover:bg-surface hover:border-action/50",
        // Light blue tint for a secondary action in a dense card («+») or a header («طلب جديد»).
        soft:
          "bg-action-soft text-action-text hover:bg-action hover:text-action-foreground",
        ghost:
          "text-foreground hover:bg-muted",
        link:
          "text-action-text underline-offset-4 hover:underline",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        success:
          "bg-success text-success-foreground hover:bg-success/90",
      },
      size: {
        // sm is 40 tall with an invisible 44×44 hit area (rule 9: row buttons 40 + touch padding).
        sm: "hit-44 h-10 px-3 text-[13px]",
        default: "h-11 px-4 py-2 text-sm",
        // v2 primary sizes: 48 (lg) · 52 (xl) · 54 (cta), text 15–16 / 600–700.
        lg: "h-12 px-5 text-[15px]",
        xl: "h-[52px] px-7 text-base font-bold",
        cta: "h-[54px] px-7 text-base font-bold",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
