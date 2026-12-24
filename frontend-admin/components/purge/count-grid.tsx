import { formatNumber } from "@/lib/format/format";
import { countLabel } from "@/lib/purge/labels";

/** Row counts of a permanent delete: shared by its preview, its result and the clean-up. */
export function CountGrid({ counts }: { counts: Record<string, number> }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {Object.entries(counts).map(([key, value]) => (
        <div
          key={key}
          className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm"
        >
          <span className="text-muted-foreground">{countLabel(key)}</span>
          <span className="font-semibold tabular-nums">{formatNumber(value)}</span>
        </div>
      ))}
    </div>
  );
}
