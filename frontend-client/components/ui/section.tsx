import * as React from "react";
import { cn } from "@/lib/utils";

export interface SectionProps extends React.HTMLAttributes<HTMLElement> { tone?: "default" | "surface" | "navy" }

/** The one section rhythm: py-14 on phones, py-24 on desktop, standard container. */
export function Section({ tone = "default", className, children, ...props }: SectionProps) {
  return (
    <section className={cn("py-14 md:py-24", tone === "surface" && "bg-surface", tone === "navy" && "bg-navy text-navy-foreground", className)} {...props}>
      <div className="container px-4 sm:px-6 lg:px-8">{children}</div>
    </section>
  );
}
