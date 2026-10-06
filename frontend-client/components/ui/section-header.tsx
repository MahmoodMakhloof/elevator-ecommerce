"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Badge, type BadgeProps } from "@/components/ui/badge";

export interface SectionHeaderProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /** Already-translated eyebrow label rendered inside a Badge. */
  eyebrow?: React.ReactNode;
  /** Badge variant for the eyebrow (defaults to "outline"). */
  eyebrowVariant?: BadgeProps["variant"];
  /** Already-translated section title (rendered as an h2). */
  title: React.ReactNode;
  /** Already-translated supporting description. */
  description?: React.ReactNode;
  /** Logical alignment of the block. */
  align?: "start" | "center";
}

const SectionHeader = React.forwardRef<HTMLDivElement, SectionHeaderProps>(
  (
    { eyebrow, eyebrowVariant = "outline", title, description, align = "start", className, ...props },
    ref
  ) => {
    const centered = align === "center";
    return (
      <div
        ref={ref}
        className={cn(
          "flex flex-col gap-3",
          centered ? "items-center text-center" : "items-start text-start",
          className
        )}
        {...props}
      >
        {eyebrow ? (
          <Badge variant={eyebrowVariant} className="uppercase tracking-wide">
            {eyebrow}
          </Badge>
        ) : null}
        <h2 className="text-2xl font-semibold leading-tight tracking-tight text-foreground md:text-3xl">
          {title}
        </h2>
        {description ? (
          <p
            className={cn(
              "max-w-2xl text-base leading-relaxed text-muted-foreground",
              centered && "mx-auto"
            )}
          >
            {description}
          </p>
        ) : null}
      </div>
    );
  }
);
SectionHeader.displayName = "SectionHeader";

export { SectionHeader };
