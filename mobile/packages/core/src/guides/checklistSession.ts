/**
 * The technician checklist on an article is ticked for this app session only
 * (same promise as the web: «لهذه الجلسة فقط»). Kept in memory per guide slug,
 * so leaving and reopening the article keeps the ticks until the app restarts.
 */

import { useCallback, useState } from 'react';

const ticked = new Map<string, ReadonlySet<number>>();

export function useSessionChecklist(slug: string) {
  const [done, setDone] = useState<ReadonlySet<number>>(() => ticked.get(slug) ?? new Set<number>());
  const toggle = useCallback(
    (i: number) => {
      setDone((prev) => {
        const next = new Set(prev);
        if (next.has(i)) next.delete(i);
        else next.add(i);
        ticked.set(slug, next);
        return next;
      });
    },
    [slug],
  );
  return { done, toggle };
}
