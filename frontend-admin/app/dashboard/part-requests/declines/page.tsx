"use client";

/**
 * «أسباب اعتذار التجار»: why traders answered a request with «غير متاح»
 * (out of stock, not my category, price unknown, other + note), counted per
 * reason for a date window (by decline date) and an optional country, plus
 * the latest notes. Feeds supply decisions (which categories lack stock or
 * traders). API: GET /admin/market/decline-reasons.
 */

import { useState } from "react";
import Link from "next/link";
import { MessageSquareText, ThumbsDown } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, EmptyState, ErrorState, LoadingState, PageHeader, Section, StatCard } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { ADMIN_LOCALE } from "@/lib/i18n";
import { flag, isoDay, percentText } from "@/lib/market";
import { DECLINE_REASON_AR, declineReasonText, declineReasonsApi } from "@/lib/seller-ops";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const n = (v: number) => v.toLocaleString(ADMIN_LOCALE);

/** What each reason usually means for the market (one short line under the bar). */
const REASON_HINT: Record<string, string> = {
  OUT_OF_STOCK: "القطعة مطلوبة ولا مخزون لدى التاجر",
  NOT_MY_CATEGORY: "وصل الطلب لتاجر خارج تخصصه: راجع أقسام التجار",
  PRICE_UNKNOWN: "التاجر لا يعرف سعر القطعة",
  OTHER: "سبب كتبه التاجر بنفسه",
  NONE: "اعتذار دون اختيار سبب (من الإصدارات السابقة)",
};

export default function DeclineReasonsPage() {
  const countries = useCountries();
  const [from, setFrom] = useState(isoDay(29));
  const [to, setTo] = useState(isoDay(0));
  const [countryCode, setCountryCode] = useState("");
  const q = useAsync(() => declineReasonsApi({ from, to, countryCode: countryCode || undefined }), [from, to, countryCode]);
  const d = q.data;
  const top = d?.byReason.filter((r) => r.reason !== "NONE").reduce<{ reason: string; count: number } | null>((best, r) => (r.count > (best?.count ?? 0) ? r : best), null);
  const max = d ? Math.max(1, ...d.byReason.map((r) => r.count)) : 1;

  return (
    <div className="space-y-5">
      <PageHeader
        title="أسباب اعتذار التجار"
        description="عندما يعتذر تاجر عن طلب يختار سببًا. الأعداد حسب تاريخ الاعتذار، وتساعد على معرفة القطع الناقصة والأقسام التي تحتاج تجارًا."
        backHref="/dashboard/part-requests"
        backLabel="السوق المفتوح"
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="decl-from">من</Label>
          <Input id="decl-from" type="date" dir="ltr" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="w-44" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="decl-to">إلى</Label>
          <Input id="decl-to" type="date" dir="ltr" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="w-44" />
        </div>
        <div className="w-52 space-y-1">
          <Label htmlFor="decl-country">الدولة</Label>
          <CountrySelect id="decl-country" value={countryCode} onChange={setCountryCode} countries={countries} emptyLabel="كل الدول" />
        </div>
      </div>

      {q.error && !d ? (
        <ErrorState error={q.error} onRetry={q.reload} />
      ) : !d ? (
        <LoadingState variant="detail" />
      ) : (
        <div aria-busy={q.refreshing} className={cn("space-y-5 transition-opacity", q.refreshing && "opacity-60")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCard label="اعتذارات في الفترة" value={n(d.total)} icon={<ThumbsDown />} />
            <StatCard
              label="السبب الأكثر تكرارًا"
              value={top ? DECLINE_REASON_AR[top.reason] ?? top.reason : "—"}
              hint={top ? `${n(top.count)} اعتذار` : "لم يُختر أي سبب في الفترة"}
              icon={<MessageSquareText />}
              tone={top ? "warning" : "neutral"}
            />
          </div>

          <Section title="الاعتذارات حسب السبب">
            {d.total === 0 ? (
              <EmptyState icon={<ThumbsDown />} title="لا اعتذارات في هذه الفترة" description="جرّب فترة أطول أو دولة أخرى." />
            ) : (
              <ul className="space-y-4">
                {d.byReason.map((r) => (
                  <li key={r.reason} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-medium">{declineReasonText(r.reason)}</span>
                      <span className="numeric whitespace-nowrap text-muted-foreground">
                        {n(r.count)} · {percentText(r.pct)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted" role="presentation">
                      <div
                        className={cn("h-full rounded-full", r.reason === "NONE" ? "bg-muted-foreground/40" : "bg-primary")}
                        style={{ width: `${(r.count / max) * 100}%` }}
                      />
                    </div>
                    {REASON_HINT[r.reason] && <p className="text-xs text-muted-foreground">{REASON_HINT[r.reason]}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="أحدث ملاحظات التجار" description="آخر 20 ملاحظة كتبها التجار مع الاعتذار في هذه الفترة." flush>
            {!d.notes.length ? (
              <EmptyState icon={<MessageSquareText />} title="لا ملاحظات في هذه الفترة" />
            ) : (
              <div className="overflow-x-auto">
                <Table className="w-full text-sm">
                  <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                    <TableRow>
                      <TableHead className="p-3 text-start">التاريخ</TableHead>
                      <TableHead className="p-3 text-start">الطلب</TableHead>
                      <TableHead className="p-3 text-start">التاجر</TableHead>
                      <TableHead className="p-3 text-start">السبب</TableHead>
                      <TableHead className="p-3 text-start">الملاحظة</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.notes.map((x, i) => (
                      <TableRow key={`${x.request?.id ?? "r"}-${x.trader?.id ?? "t"}-${i}`} className="border-t">
                        <TableCell className="whitespace-nowrap p-3">
                          <DateText value={x.at} withTime />
                        </TableCell>
                        <TableCell className="p-3">
                          {x.request ? (
                            <Link className="hover:underline" href={`/dashboard/part-requests/${x.request.id}`}>
                              {flag(x.request.countryCode)} {x.request.reference} — {x.request.title}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="p-3">
                          {x.trader ? (
                            <Link className="hover:underline" href={`/dashboard/traders/${x.trader.id}`}>
                              {x.trader.companyName}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap p-3">{declineReasonText(x.reason)}</TableCell>
                        <TableCell className="max-w-[24rem] whitespace-pre-line p-3 text-muted-foreground">{x.note}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}
