"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Clock } from "lucide-react";

import { ErrorState, LoadingState, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSaveAllSection } from "./SaveAllBar";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import {
  DEFAULT_RANGE,
  MAX_RANGES,
  NOTE_MAX,
  clearedModel,
  fromApi,
  isCleared,
  normalizeModel,
  normalizeTime,
  toApi,
  validate,
  type DayModel,
  type HoursModel,
  type OpeningHours,
} from "@/lib/opening-hours";

/**
 * «مواعيد العمل» (docs/API_V2.md §4): the weekly schedule customers see, with
 * «مفتوح الآن» / the next opening, after choosing to contact the trader. Same model
 * and local checks as the business app; PATCH /traders/me { openingHours }.
 */
export function OpeningHoursCard() {
  const { t } = useI18n();
  const h = t.settings.hours;
  const [model, setModel] = useState<HoursModel | null>(null);
  // What the server holds, to tell unsaved edits from a fresh load.
  const [baseline, setBaseline] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiClient.getMyTraderProfile().then(
      (p: { openingHours?: OpeningHours | null }) => {
        if (cancelled) return;
        const loaded = fromApi(p?.openingHours ?? null);
        setModel(loaded);
        setBaseline(JSON.stringify(loaded));
      },
      (err: unknown) => !cancelled && setError(err),
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const errors = model ? validate(model) : {};
  const setDay = (day: number, next: DayModel) => setModel((m) => (m ? { ...m, days: m.days.map((d) => (d.day === day ? next : d)) } : m));

  const save = async () => {
    if (!model) return;
    // Times typed without leaving the field («9:5») are normalized here too, not only on blur.
    const ready = normalizeModel(model);
    setModel(ready);
    if (Object.keys(validate(ready)).length) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    try {
      // All days closed and no note → null: the schedule is cleared on the server.
      await apiClient.updateTraderProfile({ openingHours: toApi(ready) });
      setBaseline(JSON.stringify(ready));
      toast.success(h.saved);
    } catch (err) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code;
      toast.error(code?.startsWith("OPENING_HOURS_") ? h.serverInvalid : getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  useSaveAllSection("hours", model !== null && baseline !== null && JSON.stringify(model) !== baseline, save);

  return (
    <Section collapsible defaultOpen={false} title={h.title} description={h.intro} icon={<Clock />}>
      {error && !model ? (
        <ErrorState error={error} onRetry={() => { setError(null); setAttempt((n) => n + 1); }} />
      ) : !model ? (
        <LoadingState />
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {/* The Section is the card: the days are plain rows inside it (no card in a card). */}
          <p id="opening-hours-time-hint" className="text-xs text-muted-foreground">
            {h.timeHint}
          </p>
          <ul className="divide-y divide-divider border-y border-divider">
            {model.days.map((d) => {
              const name = h.days[d.day as 0 | 1 | 2 | 3 | 4 | 5 | 6];
              const open = d.ranges.length > 0;
              const err = showErrors ? errors[d.day] : undefined;
              return (
                <li key={d.day} className="flex flex-col gap-2 py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <label className="flex min-h-11 min-w-32 cursor-pointer items-center gap-3 text-sm font-semibold">
                      <input
                        type="checkbox"
                        className="size-5 accent-[hsl(var(--action))]"
                        checked={open}
                        onChange={(e) => setDay(d.day, { ...d, ranges: e.target.checked ? [{ ...DEFAULT_RANGE }] : [] })}
                      />
                      {name}
                    </label>
                    {!open ? <span className="text-sm text-muted-foreground">{h.closed}</span> : null}
                    {d.ranges.map((r, i) => (
                      <span key={i} className="flex items-center gap-2">
                        <Input
                          type="time"
                          dir="ltr"
                          className="w-28 tabular"
                          aria-label={interpolate(h.fromA11y, { day: name, n: i + 1 })}
                          aria-describedby="opening-hours-time-hint"
                          value={r.open}
                          onChange={(e) => setDay(d.day, { ...d, ranges: d.ranges.map((x, j) => (j === i ? { ...x, open: e.target.value } : x)) })}
                          onBlur={() => setDay(d.day, { ...d, ranges: d.ranges.map((x, j) => (j === i ? { ...x, open: normalizeTime(x.open) } : x)) })}
                        />
                        <span className="text-muted-foreground" aria-hidden="true">–</span>
                        <Input
                          type="time"
                          dir="ltr"
                          className="w-28 tabular"
                          aria-label={interpolate(h.toA11y, { day: name, n: i + 1 })}
                          aria-describedby="opening-hours-time-hint"
                          value={r.close}
                          onChange={(e) => setDay(d.day, { ...d, ranges: d.ranges.map((x, j) => (j === i ? { ...x, close: e.target.value } : x)) })}
                          onBlur={() => setDay(d.day, { ...d, ranges: d.ranges.map((x, j) => (j === i ? { ...x, close: normalizeTime(x.close) } : x)) })}
                        />
                        {d.ranges.length > 1 ? (
                          <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => setDay(d.day, { ...d, ranges: d.ranges.filter((_, j) => j !== i) })}>
                            {h.remove}
                          </Button>
                        ) : null}
                      </span>
                    ))}
                    {open && d.ranges.length < MAX_RANGES ? (
                      <Button type="button" variant="ghost" size="sm" onClick={() => setDay(d.day, { ...d, ranges: [...d.ranges, { open: "17:00", close: "22:00" }] })}>
                        {h.addPeriod}
                      </Button>
                    ) : null}
                  </div>
                  {err ? (
                    <p role="alert" className="text-xs font-medium text-destructive">
                      {h.errors[err]}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <label className="flex max-w-md flex-col gap-1.5 text-sm">
            <span className="font-medium">{h.note}</span>
            <Input maxLength={NOTE_MAX} placeholder={h.notePlaceholder} value={model.note} onChange={(e) => setModel({ ...model, note: e.target.value })} />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="electric" disabled={saving} aria-busy={saving}>
              {h.save}
            </Button>
            {isCleared(model) ? (
              <span className="text-xs text-muted-foreground">{h.clearHint}</span>
            ) : (
              <Button type="button" variant="ghost" className="text-destructive" onClick={() => setModel(clearedModel(model))}>
                {h.clear}
              </Button>
            )}
          </div>
        </form>
      )}
    </Section>
  );
}
