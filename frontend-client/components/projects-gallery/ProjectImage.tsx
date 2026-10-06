import Image from "next/image";
import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Only the production API's uploads go through the image optimiser (it is the
 * one host in `images.remotePatterns` the optimiser can actually reach — it
 * refuses loopback/private IPs, so the dev `localhost:4422` pattern never
 * optimises). Admins may paste any http(s) URL or a site path for a gallery
 * photo; everything else is served as-is (`unoptimized`), so `next/image`
 * never throws on an unconfigured host and site paths keep resolving against
 * the page origin exactly like the old <img>.
 */
function isOptimizable(src: string): boolean {
  try {
    const u = new URL(src);
    return u.protocol === "https:" && u.hostname === "api.montralift.com" && u.pathname.startsWith("/uploads/");
  } catch {
    return false;
  }
}

/**
 * A gallery photo filling its (aspect-ratio'd, `relative`) parent. When the
 * project has no photo, a token-only placeholder holds the same space.
 */
export function ProjectImage({
  src,
  alt,
  sizes,
  priority = false,
  className,
}: {
  src: string | undefined;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  if (!src) {
    return (
      <div className="absolute inset-0 grid place-items-center bg-muted text-muted-foreground" aria-hidden>
        <Building2 className="h-10 w-10 opacity-60" strokeWidth={1.5} />
      </div>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      preload={priority}
      unoptimized={!isOptimizable(src)}
      className={cn("object-cover", className)}
    />
  );
}
