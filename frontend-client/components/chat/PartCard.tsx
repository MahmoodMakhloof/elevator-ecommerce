"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useCartStore } from "@/lib/store/cart.store";
import type { ChatPart } from "@/lib/chat/types";
import type { Item } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { displayablePrice } from "@/lib/chat/price";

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
      addItem(item, 1, undefined, price ?? undefined);
      setAdded(true);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3" dir="rtl">
      {part.image ? (
        <img src={part.image} alt={part.nameAr ?? part.name} className="h-14 w-14 rounded object-cover" />
      ) : (
        <div className="h-14 w-14 rounded bg-muted" />
      )}
      <div className="flex-1">
        <p className="text-sm font-medium">{part.nameAr ?? part.name}</p>
        <p className="text-xs text-muted-foreground">{part.category}</p>
        {price !== null && <p className="text-sm font-semibold">{formatCurrency(price)}</p>}
      </div>
      <button
        type="button"
        disabled={price === null || !part.inStock || adding || added}
        onClick={handleAdd}
        className="inline-flex min-h-11 items-center gap-1 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-50"
      >
        {price === null ? "غير متاح حاليًا" : !part.inStock ? "غير متوفر" : added ? <><Check aria-hidden className="size-4" strokeWidth={1.75} />تمت الإضافة</> : adding ? "..." : "أضف للسلة"}
      </button>
    </div>
  );
}
