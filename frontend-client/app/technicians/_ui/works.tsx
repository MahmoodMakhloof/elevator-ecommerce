"use client";

/**
 * «أعمال سابقة» (v11 roles): the provider's proof photos per service — on the
 * public profile (every offered service) and in an offer (the job's service).
 * Hidden photos never reach the API response. Photos open in a new tab (full size).
 */

import { Img } from "@/components/v2/Img";
import { useMarket } from "@/components/market/shared";
import type { WorkGroup } from "../_lib/api";

export function WorkGallery({ groups, showService = true }: { groups: WorkGroup[]; showService?: boolean }) {
  const { L, name } = useMarket();
  if (!groups.length) return null;
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.category.id} className="flex flex-col gap-2">
          {showService && <h3 className="m-0 text-sm font-semibold">{name(g.category)}</h3>}
          {g.caption && <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">{g.caption}</p>}
          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-4">
            {g.photos.map((p, i) => (
              <li key={p.id}>
                <a
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="focus-ring block rounded-sm"
                  aria-label={L(`${name(g.category)}: الصورة ${i + 1} من ${g.photos.length}`, `${name(g.category)}: photo ${i + 1} of ${g.photos.length}`)}
                >
                  <Img src={p.url} frameClassName="aspect-square rounded-sm" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
