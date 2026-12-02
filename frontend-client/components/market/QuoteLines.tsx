"use client";

import type { PartOffer, RequestLine } from "@/lib/market/types";
import { useMarket } from "./shared";

/** The lines of a multi-item quote request. */
export function RequestLinesTable({ lines }: { lines: RequestLine[] }) {
  const { L } = useMarket();
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-start">#</th>
            <th className="px-3 py-2 text-start">{L("البند", "Item")}</th>
            <th className="px-3 py-2 text-start">{L("الكمية", "Qty")}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {lines.map((l) => (
            <tr key={l.no}>
              <td className="px-3 py-2 text-muted-foreground">{l.no}</td>
              <td className="px-3 py-2">
                <span className="font-medium">{l.name}</span>
                {l.kind === "SERVICE" && <span className="ms-2 rounded bg-muted px-1.5 text-xs">{L("خدمة", "Service")}</span>}
                {[l.brand, l.partNumber, l.notes].filter(Boolean).length > 0 && (
                  <p className="text-xs text-muted-foreground">{[l.brand, l.partNumber, l.notes].filter(Boolean).join(" · ")}</p>
                )}
              </td>
              <td className="px-3 py-2 whitespace-nowrap">
                {l.quantity} {l.unit ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One offer's per-line prices, with the items sum, discount and total. */
export function OfferLinesTable({ offer, lines, decimals }: { offer: PartOffer; lines: RequestLine[]; decimals: number }) {
  const { L, money } = useMarket();
  const byLine = new Map((offer.lineItems ?? []).map((i) => [i.line, i]));
  const total = offer.total ?? Number(offer.minPrice);
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <tbody className="divide-y">
          {lines.map((l) => {
            const it = byLine.get(l.no);
            return (
              <tr key={l.no} className={it ? "" : "text-muted-foreground"}>
                <td className="px-3 py-2">
                  {l.no}. {l.name}
                  {it && (
                    <p className="text-xs text-muted-foreground">
                      {[
                        `${it.quantity} × ${money(it.unitPrice, offer.currency, decimals)}`,
                        it.alternative ? L("بديل", "Alternative") : null,
                        it.leadTimeDays != null ? L(`التوريد خلال ${it.leadTimeDays} يوم`, `Supply in ${it.leadTimeDays} days`) : null,
                        it.note,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </td>
                <td className="px-3 py-2 text-end font-semibold whitespace-nowrap">
                  {it ? money(it.subtotal, offer.currency, decimals) : L("غير مسعّر", "Not priced")}
                </td>
              </tr>
            );
          })}
          {!!offer.discount && (
            <>
              <tr>
                <td className="px-3 py-1.5 text-xs">{L("مجموع البنود", "Items sum")}</td>
                <td className="px-3 py-1.5 text-end text-xs">{money(offer.linesSum ?? total, offer.currency, decimals)}</td>
              </tr>
              <tr className="text-success">
                <td className="px-3 py-1.5 text-xs">{L("خصم", "Discount")}</td>
                <td className="px-3 py-1.5 text-end text-xs">− {money(offer.discount, offer.currency, decimals)}</td>
              </tr>
            </>
          )}
          <tr className="bg-muted/40">
            <td className="px-3 py-2 font-bold">{L("الإجمالي", "Total")}</td>
            <td className="px-3 py-2 text-end text-base font-bold">{money(total, offer.currency, decimals)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** "Priced 3 of 5" badge text, or null for single-line requests. */
export function useCoverageLabel() {
  const { L } = useMarket();
  return (o: PartOffer) => {
    const c = o.coverage;
    if (!c || c.of <= 1) return null;
    return c.full ? L("سعّر كل البنود", "All items priced") : L(`سعّر ${c.priced} من ${c.of}`, `Priced ${c.priced} of ${c.of}`);
  };
}

/** Lines × traders: unit prices (cheapest per line highlighted) and totals. */
export function CompareOffersTable({ offers, lines, decimals }: { offers: PartOffer[]; lines: RequestLine[]; decimals: number }) {
  const { L, money } = useMarket();
  const cheapest = new Map<number, number>();
  for (const o of offers) for (const i of o.lineItems ?? []) cheapest.set(i.line, Math.min(cheapest.get(i.line) ?? Infinity, i.unitPrice));
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full min-w-[480px] text-sm">
        <thead className="bg-muted/50 text-xs">
          <tr>
            <th className="px-3 py-2 text-start">{L("البند", "Item")}</th>
            {offers.map((o) => (
              <th key={o.id} className="px-3 py-2 text-end">
                {o.trader.companyName}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {lines.map((l) => (
            <tr key={l.no}>
              <td className="px-3 py-2">
                {l.no}. {l.name} <span className="text-xs text-muted-foreground">×{l.quantity}</span>
              </td>
              {offers.map((o) => {
                const it = o.lineItems?.find((i) => i.line === l.no);
                const low = it && cheapest.get(l.no) === it.unitPrice;
                return (
                  <td key={o.id} className={`px-3 py-2 text-end whitespace-nowrap ${low ? "font-semibold text-success" : ""} ${it ? "" : "text-muted-foreground"}`}>
                    {it ? money(it.unitPrice, o.currency, decimals) : "—"}
                    {it?.alternative && <span className="ms-1 text-xs">({L("بديل", "alt.")})</span>}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="bg-muted/40 font-bold">
            <td className="px-3 py-2">{L("الإجمالي", "Total")}</td>
            {offers.map((o) => (
              <td key={o.id} className="px-3 py-2 text-end whitespace-nowrap">
                {money(o.total ?? Number(o.minPrice), o.currency, decimals)}
                {o.coverage && !o.coverage.full && (
                  <p className="text-xs font-normal text-warning">{L(`${o.coverage.priced} من ${o.coverage.of}`, `${o.coverage.priced} of ${o.coverage.of}`)}</p>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
