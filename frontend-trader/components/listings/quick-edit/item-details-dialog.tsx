"use client";

import * as React from "react";

import { Money } from "@/components/portal";
import { ItemThumb } from "@/components/listings/item-thumb";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import type { QuickRow } from "@/lib/quick-edit";
import { formatNumber } from "@/lib/utils";

export interface ItemDetailsDialogProps {
  row: QuickRow | null;
  onClose: () => void;
}

/**
 * The catalog item behind a quick-edit row — photo, names, category, brand
 * and description — so the supplier can check it is the item they mean
 * before pricing it.
 */
export function ItemDetailsDialog({ row, onClose }: ItemDetailsDialogProps) {
  const { t, locale } = useI18n();
  const q = t.listings.quickEdit;

  return (
    <Dialog open={row !== null} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="flex max-h-[88dvh] max-w-lg flex-col">
        <DialogHeader>
          <DialogTitle>{q.detailsTitle}</DialogTitle>
          <DialogDescription>{q.detailsHint}</DialogDescription>
        </DialogHeader>
        {row ? (
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
            <div className="flex items-start gap-4">
              <ItemThumb images={row.images} alt={row.name} fit="contain" className="size-28 shrink-0 bg-card sm:size-36" />
              <div className="flex min-w-0 flex-col gap-1">
                <bdi className="text-lg font-semibold text-foreground">{row.name}</bdi>
                {row.secondary ? <bdi className="text-sm text-muted-foreground">{row.secondary}</bdi> : null}
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  {row.categoryName ? (
                    <>
                      <dt className="text-muted-foreground">{t.listings.category}</dt>
                      <dd className="font-medium">{row.categoryName}</dd>
                    </>
                  ) : null}
                  {row.brand ? (
                    <>
                      <dt className="text-muted-foreground">{t.listings.brand}</dt>
                      <dd className="font-medium">{row.brand}</dd>
                    </>
                  ) : null}
                  {row.listing ? (
                    <>
                      <dt className="text-muted-foreground">{t.listings.colPrice}</dt>
                      <dd className="font-medium">
                        <Money amount={row.listing.price} />
                      </dd>
                      <dt className="text-muted-foreground">{t.listings.colStock}</dt>
                      <dd className="font-medium numeric">{formatNumber(row.listing.stock, locale)}</dd>
                    </>
                  ) : null}
                </dl>
              </div>
            </div>

            {row.description ? (
              <bdi dir="auto" className="block whitespace-pre-line rounded-md bg-muted/50 p-3 text-sm leading-relaxed text-foreground">
                {row.description}
              </bdi>
            ) : (
              <p className="rounded-md bg-muted/50 p-3 text-sm text-muted-foreground">{q.detailsNoDescription}</p>
            )}
            {row.descriptionOther ? (
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted-foreground">{q.detailsOtherLanguage}</span>
                <bdi dir="auto" className="block whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                  {row.descriptionOther}
                </bdi>
              </div>
            ) : null}
          </div>
        ) : null}
        <DialogFooter>
          <Button onClick={onClose}>{q.detailsClose}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
