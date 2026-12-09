"use client";

/**
 * «طابور الموافقات» (docs/APPROVALS.md): every manual queue in one place with
 * its count, how long the oldest item has waited, a red mark past the review
 * deadline (approvals.slaHours) and the admin who owns it. Each row opens the
 * existing screen. The «مكافآت تأكيد الصفقة» tab holds the rewards an admin
 * must decide (held, over the monthly limit, or disputed by the trader).
 */

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Check, ChevronLeft, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Section, StatCard } from "@/components/admin";
import { NEEDS_ACTION_SOURCES, waitingLabel } from "@/lib/dashboard/needs-action";
import { DEAL_REWARD_REASON_AR, DEAL_REWARD_STATUS_AR, opsAdmin, type DealReward } from "@/lib/ops";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");

export default function ApprovalsPage() {
  const params = useSearchParams();
  const [tab, setTab] = useState(params.get("tab") === "dealRewards" ? "dealRewards" : "queues");
  return (
    <div className="space-y-5">
      <PageHeader
        title="طابور الموافقات"
        description="كل ما ينتظر قرار مشرف في مكان واحد. حدّد مسؤولًا لكل طابور، والأحمر تجاوز مهلة المراجعة. المبالغ تبقى بموافقة يدوية دائمًا."
      />
      <FilterTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "queues", label: "الطوابير" },
          { value: "dealRewards", label: "مكافآت تأكيد الصفقة" },
        ]}
      />
      {tab === "queues" ? <Queues /> : <DealRewards />}
    </div>
  );
}

function Queues() {
  const overview = useAsync(() => opsAdmin.approvals(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const o = overview.data;
  if (overview.loading && !o) return <LoadingState />;
  if (overview.error && !o) return <ErrorState error={overview.error} onRetry={overview.reload} />;
  if (!o) return null;
  const byKey = new Map(o.items.map((i) => [i.key, i]));
  const rows = NEEDS_ACTION_SOURCES.map((s) => ({ ...s, item: byKey.get(s.key) })).filter((r) => r.item);
  const waiting = o.items.reduce((s, i) => s + i.count, 0);
  const late = o.items.filter((i) => i.overdue && i.count > 0).length;

  const setOwner = async (source: string, adminId: string) => {
    setBusy(source);
    try {
      await opsAdmin.setOwner(source, adminId || null);
      overview.reload();
    } catch {
      toast.error("فشل التعيين");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="عناصر منتظرة" value={n(waiting)} />
        <StatCard label="طوابير تجاوزت المهلة" value={n(late)} hint={`المهلة ${n(o.slaHours)} ساعة`} />
        <StatCard label="طوابير بلا مسؤول" value={n(o.items.filter((i) => i.count > 0 && !i.ownerId).length)} />
      </div>
      <Section>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الطابور</TableHead>
              <TableHead>العدد</TableHead>
              <TableHead>الأقدم</TableHead>
              <TableHead>المسؤول</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ key, label, href, item }) => (
              <TableRow key={key} className={cn(item!.count === 0 && "text-muted-foreground")}>
                <TableCell className="font-medium">{label}</TableCell>
                <TableCell>{n(item!.count)}</TableCell>
                <TableCell>
                  <span className={cn("inline-flex items-center gap-1", item!.overdue && item!.count > 0 && "font-semibold text-destructive")}>
                    {item!.overdue && item!.count > 0 ? <AlertTriangle aria-hidden className="size-4" /> : null}
                    {item!.count > 0 ? waitingLabel(item!.oldestAgeHours ?? null) ?? "—" : "—"}
                  </span>
                </TableCell>
                <TableCell>
                  <Select value={item!.ownerId ?? "none"} disabled={busy === key} onValueChange={(v) => void setOwner(key, v === "none" ? "" : v)}>
                    <SelectTrigger aria-label={`مسؤول ${label}`} className="min-w-36"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">بلا مسؤول</SelectItem>
                      {o.admins.map((a) => (
                        <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline">
                    فتح <ChevronLeft aria-hidden className="size-4 rtl:rotate-0 ltr:rotate-180" />
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </>
  );
}

function DealRewards() {
  const [filter, setFilter] = useState("review");
  const list = useAsync(
    () => opsAdmin.dealRewards(filter === "review" ? { status: "HELD" } : filter === "capped" ? { status: "CAPPED" } : filter === "disputed" ? { disputed: "1" } : { status: "PAID" }),
    [filter],
  );
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (r: DealReward, action: "approve" | "reject" | "resolve") => {
    setBusy(r.id);
    try {
      if (action === "approve") toast.success(`النتيجة: ${DEAL_REWARD_STATUS_AR[(await opsAdmin.approveReward(r.id)).status as DealReward["status"]] ?? ""}`);
      else if (action === "reject") await opsAdmin.rejectReward(r.id);
      else await opsAdmin.resolveDispute(r.id);
      list.reload();
    } catch {
      toast.error("فشل الإجراء");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      title="مكافآت تأكيد الصفقة"
      description="تُصرف تلقائيًا للعميل الذي أكد الشراء وقيّم التاجر بعد مهلة اعتراض التاجر. هنا ما يحتاج قرارك. المبالغ من الإعدادات (dealReward.*)."
    >
      <FilterTabs
        value={filter}
        onChange={setFilter}
        options={[
          { value: "review", label: "محجوزة" },
          { value: "capped", label: "تجاوزت الحد" },
          { value: "disputed", label: "اعترض التاجر بعد الصرف" },
          { value: "paid", label: "المصروفة" },
        ]}
      />
      {list.data?.paidTotals?.length ? (
        <p className="my-3 text-sm text-muted-foreground">
          إجمالي المصروف: {list.data.paidTotals.map((t) => `${n(t.amount)} ${t.currency ?? ""} (${n(t.count)})`).join(" · ")}
        </p>
      ) : null}
      {list.loading && !list.data ? (
        <LoadingState />
      ) : list.error && !list.data ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data?.items.length ? (
        <EmptyState title="لا شيء هنا" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>التاريخ</TableHead>
              <TableHead>الطلب</TableHead>
              <TableHead>الحالة</TableHead>
              <TableHead>السبب</TableHead>
              <TableHead>المبلغ</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.data.items.map((r) => (
              <TableRow key={r.id}>
                <TableCell><DateText value={r.createdAt} /></TableCell>
                <TableCell>
                  <Link href={`/dashboard/part-requests/${r.requestId}`} className="text-primary hover:underline">فتح الطلب</Link>
                </TableCell>
                <TableCell>{DEAL_REWARD_STATUS_AR[r.status] ?? r.status}</TableCell>
                <TableCell>{r.reason ? DEAL_REWARD_REASON_AR[r.reason] ?? r.reason : r.disputedAt ? DEAL_REWARD_REASON_AR.TRADER_DISPUTE : "—"}</TableCell>
                <TableCell>{r.amount != null ? `${n(r.amount)} ${r.currency ?? ""}` : "—"}</TableCell>
                <TableCell className="space-x-2 space-x-reverse whitespace-nowrap">
                  {r.status === "HELD" || r.status === "CAPPED" ? (
                    <>
                      <Button size="sm" disabled={busy === r.id} onClick={() => void act(r, "approve")}>
                        <Check className="size-4" /> اصرف
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => void act(r, "reject")}>
                        <X className="size-4" /> ارفض
                      </Button>
                    </>
                  ) : r.disputedAt && !r.reviewedAt ? (
                    <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => void act(r, "resolve")}>
                      تمت المراجعة
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}
