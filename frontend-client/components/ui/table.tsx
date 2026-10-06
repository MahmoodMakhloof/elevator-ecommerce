import * as React from "react";
import { cn } from "@/lib/utils";

export const Table = ({
  className,
  wrapperClassName,
  ...p
}: React.HTMLAttributes<HTMLTableElement> & { wrapperClassName?: string }) => (
  <div className={cn("w-full overflow-x-auto rounded-md border border-border bg-card", wrapperClassName)}>
    <table className={cn("w-full text-small", className)} {...p} />
  </div>
);
export const THead = ({ className, ...p }: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className={cn("bg-surface text-muted-foreground", className)} {...p} />
);
export const TBody = ({ className, ...p }: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody className={cn("divide-y divide-border", className)} {...p} />
);
export const TR = ({ className, ...p }: React.HTMLAttributes<HTMLTableRowElement>) => <tr className={cn("hover:bg-surface/60", className)} {...p} />;
export const TH = ({ className, scope = "col", ...p }: React.ThHTMLAttributes<HTMLTableCellElement>) => (
  <th scope={scope} className={cn("px-4 py-3 text-start font-medium", className)} {...p} />
);
export const TD = ({ className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) => <td className={cn("px-4 py-3 align-middle", className)} {...p} />;
