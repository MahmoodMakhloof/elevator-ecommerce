"use client";

import { useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Brand } from "@/lib/types";
import { apiClient } from "@/lib/api/client";

/** Sentinel: Radix Select cannot hold an empty-string value. */
export const NO_BRAND = "__none__";

interface BrandSelectProps {
  /** Brand id, or undefined/null for "no brand". */
  value?: string | null;
  /** Receives the brand id, or null when cleared. */
  onValueChange: (brandId: string | null, brand: Brand | null) => void;
  placeholder?: string;
  disabled?: boolean;
}

/**
 * Picks a manufacturer for a product.
 *
 * Deliberately not a free-text field: typing the brand is how production ended
 * up with a lowercase `falcon` that matched nothing. A brand that does not
 * exist yet is created under Brands first.
 */
export function BrandSelect({
  value,
  onValueChange,
  placeholder = "بدون علامة تجارية",
  disabled,
}: BrandSelectProps) {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiClient.getBrands();
        if (!cancelled) setBrands(data || []);
      } catch (error) {
        console.error("Error loading brands:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // An inactive brand already on a product would otherwise vanish from the list,
  // and saving the form would silently unlink it.
  const selectedMissing =
    Boolean(value) && !loading && !brands.some((b) => b.id === value);

  return (
    <Select
      value={value || NO_BRAND}
      disabled={disabled || loading}
      onValueChange={(val) => {
        if (val === NO_BRAND) return onValueChange(null, null);
        onValueChange(val, brands.find((b) => b.id === val) ?? null);
      }}
    >
      <SelectTrigger className="w-full">
        <SelectValue placeholder={loading ? "جارٍ تحميل العلامات التجارية..." : placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_BRAND}>{placeholder}</SelectItem>
        {selectedMissing && value && (
          <SelectItem value={value}>(العلامة الحالية — غير نشطة)</SelectItem>
        )}
        {brands.map((brand) => (
          <SelectItem key={brand.id} value={brand.id}>
            {brand.name}
            {brand.nameAr ? ` — ${brand.nameAr}` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
