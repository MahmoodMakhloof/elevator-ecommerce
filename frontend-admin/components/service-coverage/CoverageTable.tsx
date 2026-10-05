"use client";

import {
  AdminCoverageRow,
  SERVICE_TYPES,
  SERVICE_TYPE_SHORT_LABELS,
  ServiceType,
} from "@/lib/service-requests";
import { EmptyState } from "@/components/admin";
import { formatNumber } from "@/lib/format/format";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MapPinned } from "lucide-react";

interface CoverageTableProps {
  rows: AdminCoverageRow[];
  /** Default fee per type (from settings), shown as the fee input's placeholder. */
  defaultFees: Record<ServiceType, number>;
  dirtySectionIds: Set<string>;
  onToggleType: (sectionId: string, type: ServiceType, isEnabled: boolean) => void;
  onFeeChange: (sectionId: string, type: ServiceType, fee: number | null) => void;
  onToggleOrders: (sectionId: string, ordersEnabled: boolean) => void;
  /** Bulk column action — applies to every row currently passed in `rows`
   * (i.e. respects the active search filter). */
  onToggleColumn: (type: ServiceType, enabled: boolean) => void;
  onToggleOrdersColumn: (enabled: boolean) => void;
}

/** Parses a fee `<input type="number">` value into what the API expects:
 * an empty box means "use the settings default", i.e. `null`. */
function parseFeeInput(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function CoverageTable({
  rows,
  defaultFees,
  dirtySectionIds,
  onToggleType,
  onFeeChange,
  onToggleOrders,
  onToggleColumn,
  onToggleOrdersColumn,
}: CoverageTableProps) {
  if (rows.length === 0) {
    return (
      <EmptyState
        compact
        icon={<MapPinned />}
        title="لا توجد محافظات مطابقة للبحث"
        description="جرّب كتابة اسم المحافظة بطريقة أخرى."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-md border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="sticky start-0 z-10 bg-surface">
              المحافظة
            </TableHead>
            {SERVICE_TYPES.map((type) => (
              <TableHead key={type} className="min-w-[160px] text-center">
                <div className="space-y-1">
                  <div>{SERVICE_TYPE_SHORT_LABELS[type]}</div>
                  <div className="flex justify-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-1.5 text-xs font-normal"
                      onClick={() => onToggleColumn(type, true)}
                    >
                      تفعيل الكل
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-1.5 text-xs font-normal"
                      onClick={() => onToggleColumn(type, false)}
                    >
                      تعطيل الكل
                    </Button>
                  </div>
                </div>
              </TableHead>
            ))}
            <TableHead className="min-w-[140px] text-center">
              <div className="space-y-1">
                <div>الطلبات</div>
                <div className="flex justify-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-1.5 text-xs font-normal"
                    onClick={() => onToggleOrdersColumn(true)}
                  >
                    تفعيل الكل
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-1.5 text-xs font-normal"
                    onClick={() => onToggleOrdersColumn(false)}
                  >
                    تعطيل الكل
                  </Button>
                </div>
              </div>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const dirty = dirtySectionIds.has(row.sectionId);
            return (
              <TableRow
                key={row.sectionId}
                className={dirty ? "bg-warning-soft" : undefined}
              >
                <TableCell
                  className={
                    "sticky start-0 z-10 font-medium " +
                    (dirty ? "bg-warning-soft" : "bg-card")
                  }
                >
                  <div className="flex items-center gap-2">
                    {row.nameAr || row.name}
                    {dirty && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-warning"
                        title="تغييرات غير محفوظة"
                        aria-label="تغييرات غير محفوظة"
                      />
                    )}
                  </div>
                </TableCell>
                {row.coverage.map((entry) => (
                  <TableCell key={entry.type} className="text-center">
                    <div className="flex flex-col items-center gap-2">
                      <Switch
                        checked={entry.isEnabled}
                        onCheckedChange={(checked) =>
                          onToggleType(row.sectionId, entry.type, checked)
                        }
                        aria-label={`${SERVICE_TYPE_SHORT_LABELS[entry.type]} — ${row.nameAr || row.name}`}
                      />
                      <Input
                        type="number"
                        min="0"
                        disabled={!entry.isEnabled}
                        placeholder={`الافتراضي ${formatNumber(defaultFees[entry.type] ?? 0)}`}
                        value={entry.inspectionFee ?? ""}
                        onChange={(e) =>
                          onFeeChange(row.sectionId, entry.type, parseFeeInput(e.target.value))
                        }
                        className="h-8 w-28 text-center"
                        aria-label={`سعر المعاينة — ${SERVICE_TYPE_SHORT_LABELS[entry.type]} — ${row.nameAr || row.name}`}
                      />
                    </div>
                  </TableCell>
                ))}
                <TableCell className="text-center">
                  <Switch
                    checked={row.ordersEnabled}
                    onCheckedChange={(checked) => onToggleOrders(row.sectionId, checked)}
                    aria-label={`الطلبات — ${row.nameAr || row.name}`}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
