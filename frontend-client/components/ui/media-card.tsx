"use client";
import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MediaCardProps {
  href: string; image: { src: string; alt: string }; title: React.ReactNode;
  description?: React.ReactNode; meta?: React.ReactNode; className?: string; sizes?: string;
}

/** Photo tile used for intents, services and categories. The whole card is the link. */
export function MediaCard({ href, image, title, description, meta, className, sizes = "(min-width:1024px) 25vw, 50vw" }: MediaCardProps) {
  return (
    <Link href={href} className={cn("group relative isolate flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-lg bg-navy text-navy-foreground shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring sm:aspect-[4/3]", className)}>
      <Image src={image.src} alt={image.alt} fill sizes={sizes} className="-z-20 object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-navy via-navy/40 to-transparent" />
      <div className="p-4 md:p-5">
        {meta ? <p className="mb-1 text-caption text-navy-foreground/80">{meta}</p> : null}
        <h3 className="flex items-center gap-2 text-h3 text-navy-foreground">
          {title}
          <ArrowLeft className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100 ltr:rotate-180" aria-hidden />
        </h3>
        {description ? <p className="mt-1 line-clamp-2 text-small text-navy-foreground/80">{description}</p> : null}
      </div>
    </Link>
  );
}
