"use client";

/**
 * COMPLETE-MARKET — price intelligence: the unit prices traders quoted in the
 * open market, per part name (or a catalog item) and currency — number of data
 * points, min / median / max — for a date range and a country; click a row for
 * the data points behind it; CSV export of either view.
 * API: GET /admin/market/prices, GET /admin/market/prices/export.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, LineChart } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, EmptyState, ErrorState, LoadingState, PageHeader, Section } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { flag, isoDay, money } from "@/lib/market";
import { marketCompleteAdmin, type PriceGroup } from "@/lib/market-complete";
import { useAsync } from "@/lib/use-async";

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");

/** Catalog item picker: search by name, pick one (its name becomes the query). */
function ItemPicker({ value, onChange }: { value: { id: string; name: string } | null; onChange: (v: { id: string; name: string } | null) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Array<{ id: string; name: string }>>([]);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    const timer = setTimeout(() => {
      apiClient
        .searchItems({ search: term, limit: 8 })
        .then((r) => setHits(r.data.map((i) => ({ id: i.id, name: i.nameAr || i.name }))))
        .catch(() => setHits([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);
  if (value) {
    return (
      <div className="flex h-10 items-center gap-2 rounded border px-3 text-sm">
        <span className="truncate">{value.name}</span>
        <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
          إزالة
        </Button>
      </div>
    );
  }
  return (
    <div className="relative">
      <Input id="price-item" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في كتالوج المتجر…" />
      {hits.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full rounded border bg-card shadow">
          {hits.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                className="w-full px-3 py-2 text-start text-sm hover:bg-muted"
                onClick={() => {
                  onChange(h);
                  setQ("");
                  setHits([]);
                }}
              >
                {h.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function MarketPricesPage() {
  const countries = useCountries();
  const [from, setFrom] = useState(isoDay(89));
  const [to, setTo] = useState(isoDay(0));
  const [countryCode, setCountryCode] = useState("");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [item, setItem] = useState<{ id: string; name: string } | null>(null);
  const [group, setGroup] = useState<PriceGroup | null>(null);
  const [exporting, setExporting] = useState(false);
  const base = { from, to, countryCode: countryCode || undefined, q: item ? undefined : q || undefined, itemId: item?.id };
  const data = useAsync(() => marketCompleteAdmin.prices({ ...base, limit: 200 }), [from, to, countryCode, q, item?.id]);
  const drill = useAsync(
    () => (group ? marketCompleteAdmin.prices({ ...base, key: group.key, limit: 1 }) : Promise.resolve(null)),
    [group?.key, group?.currency, from, to, countryCode, q, item?.id],
  );

  const exportCsv = async (key?: string) => {
    setExporting(true);
    try {
      await marketCompleteAdmin.pricesCsv({ ...base, ...(key ? { key } : {}) });
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="ذكاء الأسعار"
        description="أسعار الوحدة التي أرسلها التجار في السوق المفتوح، مجمّعة حسب اسم القطعة والعملة. البدائل المقترحة لا تُحسب."
        actions={
          <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
            <Download className="size-4" />
            تصدير CSV
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="price-from">من</Label>
          <Input id="price-from" type="date" dir="ltr" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="w-44" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="price-to">إلى</Label>
          <Input id="price-to" type="date" dir="ltr" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="w-44" />
        </div>
        <div className="w-52 space-y-1">
          <Label htmlFor="price-country">الدولة</Label>
          <CountrySelect id="price-country" value={countryCode} onChange={setCountryCode} countries={countries} emptyLabel="كل الدول" />
        </div>
        <form
          className="space-y-1"
          onSubmit={(e) => {
            e.preventDefault();
            setItem(null);
            setGroup(null);
            setQ(text.trim());
          }}
        >
          <Label htmlFor="price-q">اسم القطعة</Label>
          <div className="flex gap-2">
            <Input id="price-q" className="w-56" value={text} onChange={(e) => setText(e.target.value)} placeholder="مثال: كارت تحكم" />
            <Button type="submit" variant="outline">
              بحث
            </Button>
          </div>
        </form>
        <div className="w-72 space-y-1">
          <Label htmlFor="price-item">أو صنف من الكتالوج</Label>
          <ItemPicker
            value={item}
            onChange={(v) => {
              setItem(v);
              setGroup(null);
            }}
          />
        </div>
      </div>

      {data.error ? (
        <ErrorState error={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <LoadingState variant="table" />
      ) : !data.data.groups.length ? (
        <EmptyState icon={<LineChart className="size-6" />} title="لا توجد أسعار في هذه الفترة" description="جرّب فترة أطول أو اسمًا أقصر." />
      ) : (
        <Section
          title={`${n(data.data.groups.length)} قطعة · ${n(data.data.totalPoints)} سعر`}
          description={data.data.truncated ? "الفترة واسعة: حُسبت أحدث 20٬000 عرض فقط." : undefined}
          flush
        >
          <Table className="w-full text-sm">
            <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
              <TableRow>
                <TableHead className="p-3 text-start">القطعة</TableHead>
                <TableHead className="p-3 text-start">الأسعار</TableHead>
                <TableHead className="p-3 text-start">العروض</TableHead>
                <TableHead className="p-3 text-start">الأدنى</TableHead>
                <TableHead className="p-3 text-start">الوسيط</TableHead>
                <TableHead className="p-3 text-start">الأعلى</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.groups.map((g) => {
                const active = group?.key === g.key && group.currency === g.currency;
                return (
                  <TableRow
                    key={`${g.key}|${g.currency}`}
                    className={`cursor-pointer border-t hover:bg-muted/40 ${active ? "bg-muted" : ""}`}
                    onClick={() => setGroup(active ? null : g)}
                  >
                    <TableCell className="p-3 font-medium">{g.name}</TableCell>
                    <TableCell className="p-3">{n(g.count)}</TableCell>
                    <TableCell className="p-3">{n(g.offers)}</TableCell>
                    <TableCell className="p-3">{money(g.min, g.currency, 3)}</TableCell>
                    <TableCell className="p-3 font-semibold">{money(g.median, g.currency, 3)}</TableCell>
                    <TableCell className="p-3">{money(g.max, g.currency, 3)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Section>
      )}

      {group && (
        <Section
          title={`تفاصيل: ${group.name}`}
          actions={
            <Button size="sm" variant="outline" onClick={() => void exportCsv(group.key)} disabled={exporting}>
              <Download className="size-4" />
              CSV
            </Button>
          }
          flush
        >
          {drill.error ? (
            <ErrorState error={drill.error} onRetry={drill.reload} />
          ) : !drill.data ? (
            <LoadingState variant="table" />
          ) : (
            <Table className="w-full text-sm">
              <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                <TableRow>
                  <TableHead className="p-3 text-start">التاريخ</TableHead>
                  <TableHead className="p-3 text-start">الطلب</TableHead>
                  <TableHead className="p-3 text-start">الاسم كما كُتب</TableHead>
                  <TableHead className="p-3 text-start">سعر الوحدة</TableHead>
                  <TableHead className="p-3 text-start">التاجر</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(drill.data.points ?? [])
                  .filter((p) => p.currency === group.currency)
                  .map((p, i) => (
                    <TableRow key={`${p.requestId}-${p.traderId}-${i}`} className="border-t">
                      <TableCell className="p-3">
                        <DateText value={p.at} />
                      </TableCell>
                      <TableCell className="p-3">
                        {flag(p.countryCode)}{" "}
                        <Link className="hover:underline" href={`/dashboard/part-requests/${p.requestId}`}>
                          {p.reference}
                        </Link>
                      </TableCell>
                      <TableCell className="p-3">{p.name}</TableCell>
                      <TableCell className="p-3">{money(p.unitPrice, p.currency, 3)}</TableCell>
                      <TableCell className="p-3">
                        <Link className="hover:underline" href={`/dashboard/traders/${p.traderId}`}>
                          {p.traderName ?? "—"}
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          )}
        </Section>
      )}
    </div>
  );
}
