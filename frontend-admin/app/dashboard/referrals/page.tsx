"use client";

/**
 * GROWTH — «هات زميلك» (growth item 4). Invites, how many completed a first order, rewards paid
 * (per currency, never mixed), top inviters, and the review queue: invites held because several
 * accounts signed up from the same device, or the friend used the inviter's own number. Approve
 * pays at once if the friend already completed a first order (the monthly cap is lifted for it);
 * reject means the invite never earns a reward. Amounts, cap and rules: الإعدادات ← الأسواق
 * (referral.*). API: GET /admin/referral/report|flagged, POST /admin/referral/:id/approve|reject.
 */

import { useState } from "react";
import { Check, Gift, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, EmptyState, ErrorState, LoadingState, PageHeader, Section, StatCard } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { FLAG_REASON_AR, REFERRAL_STATUS_AR, referralAdmin, type ReferralFlagged, type ReferralPerson } from "@/lib/referral";
import { useAsync } from "@/lib/use-async";

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");
const amount = (v: number, currency: string | null) => `${v.toLocaleString("ar-EG-u-nu-latn", { maximumFractionDigits: 3 })} ${currency ?? ""}`.trim();
const who = (p: ReferralPerson) => [p.name, p.phone].filter(Boolean).join(" · ") || p.id.slice(0, 8);

export default function ReferralsPage() {
  const countries = useCountries();
  const [countryCode, setCountryCode] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const report = useAsync(
    () => referralAdmin.report({ ...(from ? { from } : {}), ...(to ? { to } : {}), ...(countryCode ? { countryCode } : {}) }),
    [from, to, countryCode],
  );
  const queue = useAsync(() => referralAdmin.flagged(countryCode || undefined), [countryCode]);
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (f: ReferralFlagged, action: "approve" | "reject") => {
    setBusy(f.id);
    try {
      const r = await referralAdmin[action](f.id);
      toast.success(action === "reject" ? "اترفضت الدعوة" : `اتعملت الموافقة: ${REFERRAL_STATUS_AR[r.status] ?? r.status}`);
      queue.reload?.();
      report.reload?.();
    } catch (e) {
      const m = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof m === "string" ? m : "فشل الإجراء");
    } finally {
      setBusy(null);
    }
  };

  const r = report.data;
  return (
    <div className="space-y-5">
      <PageHeader
        title="هات زميلك"
        description="الدعوات والمكافآت والحالات المشبوهة. المكافأة تُصرف لمحفظة الداعي بعد أول طلب مكتمل للمدعو، وتُضبط من الإعدادات (referral.*)."
      />

      <Section title="الفلاتر">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="ref-country">الدولة</Label>
            <CountrySelect id="ref-country" value={countryCode} onChange={setCountryCode} countries={countries} emptyLabel="كل الدول" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ref-from">من</Label>
            <Input id="ref-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ref-to">إلى</Label>
            <Input id="ref-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
      </Section>

      {report.loading && !r ? (
        <LoadingState />
      ) : report.error && !r ? (
        <ErrorState error={report.error} onRetry={report.reload} />
      ) : r ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="دعوات" value={n(r.invited)} hint={`${r.window.from} ← ${r.window.to}`} />
            <StatCard label="أكملوا أول طلب" value={n(r.qualified)} hint={r.qualifiedPct === null ? "—" : `${n(r.qualifiedPct)}%`} />
            <StatCard label="مكافآت مصروفة" value={n(r.rewards.reduce((s, x) => s + x.count, 0))} />
            <StatCard label="للمراجعة" value={n(r.byStatus.FLAGGED ?? 0)} />
          </div>

          <Section title="المكافآت المصروفة (لكل عملة)" icon={<Gift className="size-4" aria-hidden />}>
            {r.rewards.length === 0 ? (
              <EmptyState title="لسه مفيش مكافآت مصروفة في الفترة دي" />
            ) : (
              <ul className="space-y-1 text-sm">
                {r.rewards.map((x) => (
                  <li key={x.currency ?? "-"}>
                    {amount(x.total, x.currency)} · {n(x.count)} مكافأة
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
              {Object.entries(r.byStatus).map(([s, c]) => (
                <span key={s} className="rounded-sm bg-muted px-2 py-1">
                  {REFERRAL_STATUS_AR[s] ?? s}: {n(c)}
                </span>
              ))}
            </div>
          </Section>

          <Section title="أكتر الناس اللي جابوا مستخدمين">
            {r.topReferrers.length === 0 ? (
              <EmptyState title="لا دعوات في الفترة دي" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>الداعي</TableHead>
                    <TableHead>النوع</TableHead>
                    <TableHead>دعوات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.topReferrers.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell>{who(t)}</TableCell>
                      <TableCell>{t.role ?? "—"}</TableCell>
                      <TableCell className="numeric">{n(t.invited)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>
        </>
      ) : null}

      <Section title="حالات مشبوهة (للمراجعة)" description="الموافقة تصرف المكافأة لو المدعو كمّل أول طلب، وإلا تستنى. الرفض نهائي.">
        {queue.loading && !queue.data ? (
          <LoadingState />
        ) : queue.error && !queue.data ? (
          <ErrorState error={queue.error} onRetry={queue.reload} />
        ) : !queue.data?.length ? (
          <EmptyState title="مفيش حالات للمراجعة" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>السبب</TableHead>
                <TableHead>الداعي</TableHead>
                <TableHead>المدعو</TableHead>
                <TableHead>نفس الجهاز</TableHead>
                <TableHead>أول طلب</TableHead>
                <TableHead>التاريخ</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {queue.data.map((f) => (
                <TableRow key={f.id}>
                  <TableCell>{FLAG_REASON_AR[f.reason ?? ""] ?? f.reason ?? "—"}</TableCell>
                  <TableCell>{who(f.referrer)}</TableCell>
                  <TableCell>{who(f.referred)}</TableCell>
                  <TableCell className="numeric">{n(f.sameDeviceCount)}</TableCell>
                  <TableCell>{f.qualifiedAt ? <DateText value={f.qualifiedAt} /> : "لسه"}</TableCell>
                  <TableCell>
                    <DateText value={f.createdAt} />
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy === f.id} onClick={() => void act(f, "approve")}>
                        <Check className="size-4" aria-hidden />
                        موافقة
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy === f.id} onClick={() => void act(f, "reject")}>
                        <X className="size-4" aria-hidden />
                        رفض
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </div>
  );
}
