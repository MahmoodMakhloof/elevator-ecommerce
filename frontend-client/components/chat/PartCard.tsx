"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, FileText } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useCartStore } from "@/lib/store/cart.store";
import type { ChatPart } from "@/lib/chat/types";
import type { Item } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { displayablePrice } from "@/lib/chat/price";
import { storeItemRequestHref } from "@/lib/market/item-request";

export function PartCard({ part }: { part: ChatPart }) {
  const addItem = useCartStore((s) => s.addItem);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const price = displayablePrice(part.price);

  const handleAdd = async () => {
    setAdding(true);
    try {
      const item = (await apiClient.getItem(part.itemId)) as Item;
      // No supplierId: the bot is public and must not name the winning
      // supplier. Checkout re-plans suppliers server-side anyway.
      // No listed price: the cart's quote section («اطلب عروض أسعار»), as ProductCard does.
      if (price === null) addItem(item, 1, undefined, 0, "QUOTE");
      else addItem(item, 1, undefined, price);
      setAdded(true);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-lg bg-card shadow-1 p-3" dir="rtl">
      {part.image ? (
        <img src={part.image} alt={part.nameAr ?? part.name} className="size-14 shrink-0 rounded-md bg-photo object-contain" />
      ) : (
        <div className="size-14 shrink-0 rounded-md bg-well" />
      )}
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-semibold leading-snug">{part.nameAr ?? part.name}</p>
        <p className="text-xs text-muted-foreground">{part.category}</p>
        {price !== null && <p className="text-sm font-semibold">{formatCurrency(price)}</p>}
      </div>
      {price === null ? (
        // No listed price: ask for a quote instead of a dead «غير متاح» (owner,
        // 2026-12-20), as the product cards do: the open-market request prefilled
        // with this part, or the cart's «اطلب عروض أسعار» list.
        <div className="flex shrink-0 flex-col gap-1">
          <Link
            href={storeItemRequestHref({ id: part.itemId, name: part.name, nameAr: part.nameAr, images: part.image ? [part.image] : undefined })}
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-md bg-action px-3 text-xs font-medium text-action-foreground"
          >
            <FileText aria-hidden className="size-4" strokeWidth={1.75} />
            اطلب عرض سعر
          </Link>
          <button
            type="button"
            disabled={adding || added}
            onClick={handleAdd}
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-md border border-border px-3 text-xs font-medium text-action-text disabled:opacity-60"
          >
            {added ? <><Check aria-hidden className="size-4" strokeWidth={1.75} />أُضيف للطلب</> : adding ? "..." : "أضف لطلب الأسعار"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={!part.inStock || adding || added}
          onClick={handleAdd}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md bg-action px-3 text-xs font-medium text-action-foreground disabled:opacity-50"
        >
          {!part.inStock ? "غير متوفر" : added ? <><Check aria-hidden className="size-4" strokeWidth={1.75} />تمت الإضافة</> : adding ? "..." : "أضف للسلة"}
        </button>
      )}
    </div>
  );
}
