import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * A brand's logo in a fixed square, or its monogram when it has none, so a
 * grid of brands keeps one rhythm whichever logos exist. Logos are rendered
 * unoptimised: they come from the admin and may live on any host.
 */
export function BrandMark({
  name,
  logo,
  className,
}: {
  name: string;
  logo?: string | null;
  className?: string;
}) {
  const monogram = name.trim().slice(0, 2).toUpperCase();

  return (
    <span
      aria-hidden
      className={cn(
        "relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-md border border-border",
        logo ? "bg-card p-1.5" : "bg-accent text-accent-foreground",
        className,
      )}
    >
      {logo ? (
        <Image src={logo} alt="" fill unoptimized sizes="48px" className="object-contain p-1.5" />
      ) : (
        <span className="text-small font-bold">
          {monogram}
        </span>
      )}
    </span>
  );
}
