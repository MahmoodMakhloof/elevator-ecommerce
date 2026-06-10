"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Badge, type BadgeProps } from "@/components/ui/badge";

export interface SectionHeaderProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  eyebrow?: React.ReactNode;
  eyebrowVariant?: BadgeProps["variant"];
  title: React.ReactNode;
  description?: React.ReactNode;
  align?: "start" | "center";
}

const SectionHeader = React.forwardRef<HTMLDivElement, SectionHeaderProps>(
  (
    {
      className,
      eyebrow,
      eyebrowVariant = "outline",
      title,
      description,
      align = "start",
      ...props
    },
    ref
  ) => (
    <div
      ref={ref}
      className={cn(
        "flex flex-col gap-3",
        align === "center" ? "items-center text-center" : "items-start text-start",
        className
      )}
      {...props}
    >
      {eyebrow ? (
        <Badge variant={eyebrowVariant} className="uppercase tracking-wide">
          {eyebrow}
        </Badge>
      ) : null}
      <h2 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
        {title}
      </h2>
      {description ? (
        <p
          className={cn(
            "max-w-2xl text-base leading-relaxed text-muted-foreground",
            align === "center" && "mx-auto"
          )}
        >
          {description}
        </p>
      ) : null}
    </div>
  )
);
SectionHeader.displayName = "SectionHeader";

export { SectionHeader };
