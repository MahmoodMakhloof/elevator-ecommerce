"use client";

/**
 * STORE <-> USED link, two separate modules joined by two small reads:
 *  - UsedAlternatives: on a store product that is unavailable, «بدائل مستعملة»
 *    (approved used listings only; renders nothing while the product is in stock).
 *  - NewEquivalentLink: on a used listing, «متوفر جديد في المتجر» with the store price.
 * Customer-facing prices only; no supplier or seller identity is ever shown here.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { assetUrl } from "@/lib/used/asset";
import { useUsedSession } from "@/lib/used/adapter";
import { storeLinkApi, type NewEquivalent, type UsedAlternative } from "@/lib/used/storeLink";
import { trackUsage } from "@/lib/analytics/usage";
import { Pill, card, useUsedCopy } from "./kit";

export function UsedAlternatives({ itemId }: { itemId: string }) {
  const c = useUsedCopy();
  const { countryCode } = useUsedSession();
  const [items, setItems] = useState<UsedAlternative[]>([]);

  useEffect(() => {
    let live = true;
    storeLinkApi
      .alternatives(itemId, countryCode)
      .then((r) => live && setItems(r.unavailable ? r.items : []))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, [itemId, countryCode]);

  if (!items.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 pb-8" aria-label={c.L("بدائل مستعملة", "Used alternatives")}>
      <div className={`${card} space-y-3`}>
        <div>
          <h2 className="text-lg font-bold">{c.L("بدائل مستعملة", "Used alternatives")}</h2>
          <p className="text-[13px] text-muted-foreground">{c.L("هذا المنتج غير متوفر حاليًا. هذه إعلانات مستعملة معتمدة قد تناسبك.", "This product is unavailable right now. These approved used listings may suit you.")}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((l) => (
            <Link
              key={l.id}
              href={`/used/${l.id}`}
              onClick={() => trackUsage("store.used_alternative_clicked", { itemId, listingId: l.id })}
              className="flex gap-3 rounded p-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {l.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={assetUrl(l.image)} alt={l.title} className="size-20 shrink-0 rounded-sm bg-surface-sunken object-cover" loading="lazy" />
              ) : null}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="line-clamp-2 text-sm font-medium">{l.title}</p>
                <p dir="auto" className="text-sm font-bold tabular-nums">{c.price(l)}</p>
                <div className="flex flex-wrap gap-1">
                  <Pill tone="warning">{c.L("مستعمل", "Used")}</Pill>
                  {l.condition ? <Pill>{c.condition(l.condition)}</Pill> : null}
                  {l.safetyCritical ? <Pill tone="warning">{c.L("قطعة أمان", "Safety part")}</Pill> : null}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function NewEquivalentLink({ listingId }: { listingId: string }) {
  const c = useUsedCopy();
  const [item, setItem] = useState<NewEquivalent | null>(null);

  useEffect(() => {
    let live = true;
    storeLinkApi
      .newEquivalent(listingId)
      .then((r) => live && setItem(r.item))
      .catch(() => live && setItem(null));
    return () => {
      live = false;
    };
  }, [listingId]);

  if (!item) return null;
  const name = c.ar ? item.nameAr || item.name : item.name;
  return (
    <div className="mx-auto max-w-3xl px-4 pb-8">
      <Link
        href={`/items/${encodeURIComponent(item.slug || item.id)}`}
        onClick={() => trackUsage("used.new_equivalent_clicked", { listingId, itemId: item.id })}
        className={`${card} flex items-center gap-3 transition-shadow hover:shadow-2`}
      >
        {item.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={assetUrl(item.image)} alt={name} className="size-16 shrink-0 rounded-sm bg-surface-sunken object-cover" loading="lazy" />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-success">{c.L("متوفر جديد في المتجر", "Available new in the store")}</p>
          <p className="line-clamp-1 text-sm">{name}</p>
          <p dir="ltr" className="text-sm font-bold tabular-nums">{c.money(item.price, item.currency)}</p>
        </div>
      </Link>
    </div>
  );
}
