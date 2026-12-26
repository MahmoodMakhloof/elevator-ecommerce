import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ELEVATOR_MODEL } from "@/content/guides/lessons/elevator";
import { spotOn } from "@/content/guides/places";
import { GUIDE_VIEWS } from "@/content/guides/views";
import { guideHref, partCard, partPicture } from "@/components/guides/guide-data";

/**
 * Where to go for a code: the part it speaks of, marked on the lift, and the way to its 3D lesson. From the first of the
 * code's guides that is a part of the lift; nothing when none is.
 */
export function CodePlace({ guides, title, open }: { guides: string[]; title: string; open: string }) {
  const slug = guides.find((g) => spotOn(g));
  const at = slug && spotOn(slug);
  const part = slug && partCard(slug);
  const spot = at && GUIDE_VIEWS[ELEVATOR_MODEL.key]?.viewSpots?.[at.place.key]?.[at.node];
  if (!at || !part || !spot) return null;
  return (
    <Link href={`${guideHref(slug)}#faults`} dir="rtl" lang="ar" className="focus-ring group flex items-stretch overflow-hidden rounded-xl border border-border bg-card hover:border-action/50">
      <span className="relative block aspect-[4/3] w-36 shrink-0 bg-photo sm:w-52">
        {/* A small fixed file of the guide's own build. */}
        <img src={partPicture(ELEVATOR_MODEL.key, `-${at.place.key}-m`)} alt={`${part.nameAr}: ${at.place.nameAr}`} width={208} height={156} className="absolute inset-0 size-full object-contain" />
        <span aria-hidden style={{ left: `${spot[0] * 100}%`, top: `${spot[1] * 100}%` }} className="absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-action bg-action/25 shadow-2" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-4 py-3">
        <span className="text-sm text-muted-foreground">{title}</span>
        <span className="font-bold leading-6">
          {part.nameAr} <span className="font-normal text-muted-foreground">({at.place.nameAr})</span>
        </span>
        <span className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-action-text group-hover:underline">
          {open}
          <ArrowLeft className="size-4" aria-hidden />
        </span>
      </span>
    </Link>
  );
}
