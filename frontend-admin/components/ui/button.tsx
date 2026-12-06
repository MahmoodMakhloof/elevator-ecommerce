import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Montra button (tokens mirror frontend-client).
 *
 * variant: default (brand indigo) | electric (THE primary CTA of a page — use
 *   once) | secondary | outline | ghost | link | destructive | success
 * size: sm | default | lg | xl | icon | icon-sm | icon-lg
 *
 * Directional icons: LTR-drawn "forward" icons (ArrowRight, ChevronRight) need
 * `rtl:rotate-180`; ChevronLeft used as RTL "forward" needs `ltr:rotate-180`.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded text-sm font-semibold transition-[color,background-color,border-color,box-shadow] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-sm hover:bg-primary-hover hover:shadow-primary active:translate-y-px",
        electric:
          "bg-electric text-electric-foreground shadow-electric hover:bg-electric-hover active:translate-y-px",
        secondary:
          "border border-border bg-secondary text-secondary-foreground hover:bg-muted active:translate-y-px",
        outline:
          "border border-border-strong bg-card text-foreground shadow-xs hover:border-primary/40 hover:bg-surface active:translate-y-px",
        ghost: "text-foreground hover:bg-muted active:translate-y-px",
        link: "h-auto px-0 text-primary underline-offset-4 hover:underline",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90 active:translate-y-px",
        success:
          "bg-success text-success-foreground shadow-sm hover:bg-success/90 active:translate-y-px",
      },
      size: {
        // docs/DESIGN_PREMIUM.md rule 9: touch ≥ 44. sm/icon-sm are 40 tall
        // with an invisible 44×44 hit area (.hit-44 in globals.css).
        sm: "hit-44 h-10 px-3 text-[13px]",
        default: "h-11 px-4 py-2",
        lg: "h-12 px-5",
        xl: "h-[52px] px-7 text-base",
        icon: "size-11",
        "icon-sm": "hit-44 size-10",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
