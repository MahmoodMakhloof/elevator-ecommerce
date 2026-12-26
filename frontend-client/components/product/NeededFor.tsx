import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { guideHref } from "@/components/guides/guide-data";
import { guideBySlug } from "@/content/guides";
import { neededFor } from "@/content/guides/needed";

/**
 * When this part is the one at fault: what is seen, and how to be sure before paying for it. The lines are the lessons'
 * own (content/guides), read from the part back to its faults. Nothing for a part no lesson names.
 */
export function NeededFor({ name, shelf }: { name: string; shelf?: string | null }) {
  const faults = neededFor(name, shelf);
  if (faults.length === 0) return null;
  return (
    <section aria-labelledby="needed-for" className="mt-12 max-w-3xl">
      <h2 id="needed-for" className="mb-3 text-base font-bold text-foreground">
        أعطال قد تحتاج هذه القطعة
      </h2>
      <div className="divide-y divide-divider rounded-lg bg-card px-4 shadow-1">
        {faults.map(({ slug, fault }) => (
          <details key={fault.seeAr} className="group py-1">
            <summary className="focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-sm text-[15px] font-medium marker:hidden">
              <span>{fault.seeAr}</span>
              <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" strokeWidth={1.75} aria-hidden />
            </summary>
            <div className="space-y-2 pb-3 text-[15px] leading-7 text-foreground/90">
              <p>{fault.whyAr}</p>
              <p>
                <span className="font-medium text-foreground">تأكد قبل الشراء: </span>
                {fault.proveAr}
              </p>
              <Link href={guideHref(slug)} className="focus-ring inline-flex min-h-11 items-center rounded-sm font-medium text-action-text hover:underline">
                {guideBySlug(slug)?.titleAr}
              </Link>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
