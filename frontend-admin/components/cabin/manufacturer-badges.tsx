import { Eye, EyeOff } from "lucide-react";

import type { CabinManufacturerRow } from "@/lib/types/cabin-manufacturer";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/admin";

type Flags = Pick<CabinManufacturerRow, "isActive" | "isVerified" | "publiclyVisible"> & { hasPricing?: boolean };

/**
 * A cabin manufacturer's account flags, shared by the list and the detail page
 * so both read the same: active state, verified, pricing set, customer visibility.
 * `showPricing` is off on the detail page, which has its own pricing section.
 */
export function ManufacturerBadges({ factory, showPricing = true }: { factory: Flags; showPricing?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge status={factory.isActive ? "ACTIVE" : "INACTIVE"} />
      {factory.isVerified ? <Badge variant="success">موثّق</Badge> : null}
      {showPricing && factory.hasPricing ? <Badge variant="info">تم إعداد الأسعار</Badge> : null}
      {factory.publiclyVisible ? (
        <Badge variant="success">
          <Eye aria-hidden="true" />
          ظاهر للعملاء
        </Badge>
      ) : (
        <Badge variant="warning">
          <EyeOff aria-hidden="true" />
          مخفي عن العملاء
        </Badge>
      )}
    </div>
  );
}
