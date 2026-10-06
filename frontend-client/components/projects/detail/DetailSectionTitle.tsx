import type * as React from "react";

/** Icon + h2 heading used by the project page's sections (orders, BOM). */
export function DetailSectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
        {icon}
      </span>
      <h2 className="text-h3 text-foreground">{title}</h2>
    </div>
  );
}
