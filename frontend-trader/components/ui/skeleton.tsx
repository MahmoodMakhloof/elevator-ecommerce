import { cn } from "@/lib/utils";

/** Shimmer placeholder (uses the `.skeleton` utility from globals.css). */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("skeleton rounded", className)}
      {...props}
    />
  );
}

export { Skeleton };
