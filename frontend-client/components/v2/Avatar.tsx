/**
 * Avatar for traders, technicians and companies (ق٧): a photo in a circle (or
 * a rounded square for businesses), otherwise the first letter on
 * action-soft, or white on ink-2 when the avatar sits on the navy surface; a
 * person without a name yet gets the person icon.
 */
import { UserRound } from "lucide-react";
import { initialOf } from "@/lib/account/name";
import { cn } from "@/lib/utils";

const SIZES = { sm: "size-10 text-[15px]", md: "size-12 text-lg", lg: "size-16 text-2xl" } as const;

export function Avatar({
  name,
  src,
  size = "md",
  tone = "light",
  shape = "square",
  className,
}: {
  name: string;
  src?: string | null;
  size?: keyof typeof SIZES;
  tone?: "light" | "ink" | "dark";
  shape?: "square" | "round";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden font-bold",
        SIZES[size],
        shape === "round" ? "rounded-full" : size === "lg" ? "rounded-xl" : "rounded-md",
        tone === "dark" ? "bg-ink-2 text-white" : tone === "ink" ? "bg-ink text-white" : "bg-action-soft text-action-text",
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="absolute inset-0 size-full bg-card object-cover" loading="lazy" />
      ) : name.trim() ? (
        initialOf(name)
      ) : (
        <UserRound className="size-1/2" strokeWidth={1.75} />
      )}
    </span>
  );
}
