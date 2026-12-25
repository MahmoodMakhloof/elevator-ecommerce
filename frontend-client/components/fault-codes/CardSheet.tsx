import { ChevronDown } from "lucide-react";
import { cardSheet } from "@/lib/fault-codes/cards";

/**
 * «بطاقة الكارت»: inputs, reading the log and the settings its codes speak of (packages/fault-reader/cards.ts).
 * Arabic reference; the English view keeps the codes alone.
 */
export function CardSheet({ brand, model, board }: { brand: string; model: string; board: string }) {
  const sheet = cardSheet(brand, model);
  if (!sheet) return null;
  return (
    <section dir="rtl" lang="ar" aria-labelledby="card-sheet">
      <h2 id="card-sheet" className="text-xl font-bold">
        بطاقة {board}
      </h2>
      <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">{sheet.intro}</p>
      <div className="mt-4 divide-y divide-divider overflow-hidden rounded-lg border border-border bg-card">
        {sheet.sections.map((s, i) => (
          <details key={s.id} open={i === 0} className="group">
            <summary className="focus-ring flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-bold hover:bg-surface [&::-webkit-details-marker]:hidden">
              {s.title}
              <ChevronDown className="size-5 shrink-0 text-muted-foreground group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-4">
              {s.note ? <p className="mb-3 text-sm leading-relaxed text-muted-foreground">{s.note}</p> : null}
              {s.steps ? (
                <ol className="list-decimal space-y-2 ps-6 text-[15px] leading-relaxed">
                  {s.steps.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ol>
              ) : null}
              {s.rows ? (
                <dl className="divide-y divide-divider">
                  {s.rows.map((r) => (
                    <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-2 text-[15px] leading-relaxed sm:grid-cols-[180px_minmax(0,1fr)_auto]">
                      <dt className="font-bold">
                        <bdi>{r.key}</bdi>
                      </dt>
                      <dd className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">{r.text}</dd>
                      {r.value ? (
                        <dd dir="ltr" className="col-start-2 row-start-1 font-semibold tabular-nums text-muted-foreground sm:col-start-3">
                          {r.value}
                        </dd>
                      ) : null}
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          </details>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">من {sheet.source}. راجع كتالوج الكارت قبل أي تعديل.</p>
    </section>
  );
}
