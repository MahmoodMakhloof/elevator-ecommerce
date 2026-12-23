"use client";

/**
 * OWNER: agent "COMPLETE-SERVICES". «عقود الصيانة» (provider): my contracts and
 * a proposal form — to a customer who contacted me (job or profile) or by the
 * customer's Montra phone. `?jobId=` pre-selects that job.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiError, useMarket } from "@/components/market/shared";
import { localDay } from "@/lib/utils";
import { contractsApi, type Candidate, type Contract } from "../../technicians/_lib/contracts";
import { ContractRow } from "../../technicians/contracts/ContractsClient";
import { ProviderGate, useMyProvider } from "../_guard";
import { RowsSkeleton } from "../../technicians/_ui/list";

export function ProviderContractsClient() {
  const { me, error, reload } = useMyProvider("/provider/contracts");
  const isCompany = useAuthStore((s) => s.user?.proType === "COMPANY");
  return (
    <ProviderGate me={me} error={error}>
      {isCompany ? <Inner onReload={reload} /> : <CompanyOnly />}
    </ProviderGate>
  );
}

/** Maintenance contracts are a company product (owner, 2026-12-21). */
function CompanyOnly() {
  const { L } = useMarket();
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-3 px-4 py-12 text-center">
      <h1 className="m-0 text-xl font-bold">{L("عقود الصيانة للشركات", "Maintenance contracts are for companies")}</h1>
      <p className="m-0 text-sm leading-relaxed text-muted-foreground">
        {L(
          "عقد الصيانة الشهري متاح للشركات الموثّقة. كفني، قدّم عرضك على كل طلب صيانة يصلك برسومك.",
          "Monthly maintenance contracts are for verified companies. As a technician, answer each maintenance request with your own fee.",
        )}
      </p>
      <Link href="/provider" className="focus-ring press inline-flex h-12 items-center justify-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">
        {L("طلبات الشغل", "Job requests")}
      </Link>
    </div>
  );
}

function Inner({ onReload: _ }: { onReload: () => void }) {
  const { L, name } = useMarket();
  const params = useSearchParams();
  const router = useRouter();
  const [items, setItems] = useState<Contract[] | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [open, setOpen] = useState(!!params.get("jobId"));
  const [target, setTarget] = useState<string>(params.get("jobId") ? `job:${params.get("jobId")}` : "phone");
  const [f, setF] = useState({ customerPhone: "", elevatorsCount: "1", buildingAddress: "", brand: "", monthlyPrice: "", visitsPerMonth: "1", months: "12", startDate: localDay(), terms: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    contractsApi.providerList().then((r) => setItems(r.items)).catch(() => setItems([]));
    contractsApi.candidates().then((r) => setCandidates(r.items)).catch(() => undefined);
  }, []);

  const submit = async () => {
    setBusy(true);
    try {
      const [kind, id] = target.split(":");
      const c = await contractsApi.propose({
        ...(kind === "job" ? { jobId: id } : kind === "reveal" ? { revealId: id } : { customerPhone: f.customerPhone.trim() }),
        elevatorsCount: Number(f.elevatorsCount),
        buildingAddress: f.buildingAddress.trim(),
        brand: f.brand.trim() || undefined,
        monthlyPrice: Number(f.monthlyPrice),
        visitsPerMonth: Number(f.visitsPerMonth),
        months: Number(f.months),
        startDate: new Date(`${f.startDate}T00:00:00Z`).toISOString(),
        terms: f.terms.trim() || undefined,
      });
      toast.success(L("أُرسل العرض للعميل ليقبله من حسابه", "Offer sent; the customer accepts it in their account"));
      router.push(`/provider/contracts/${c.id}`);
    } catch (err) {
      toast.error(apiError(err, L("تعذّر إرسال العرض", "Could not send the offer")));
    } finally {
      setBusy(false);
    }
  };
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const valid = f.buildingAddress.trim().length >= 5 && Number(f.monthlyPrice) >= 0 && f.monthlyPrice !== "" && (target !== "phone" || f.customerPhone.trim().length >= 8);

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{L("عقود الصيانة", "Maintenance contracts")}</h1>
        <Button variant="electric" onClick={() => setOpen((o) => !o)}><Plus />{L("عرض عقد جديد", "New contract offer")}</Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {L(
          "اعرض على عملائك عقد صيانة شهريًا: يقبله العميل من حسابه، وتُجدول الزيارات تلقائيًا، وتسجّل كل زيارة ليؤكدها. الدفع مباشرةً بينكما ومونترا تسجّل السعر فقط.",
          "Offer your customers a monthly maintenance contract: they accept in their account, visits are scheduled, you log each visit for them to confirm. Payment stays between you; Montra records the price only.",
        )}
      </p>

      {open && (
        <section className="rounded-lg bg-card shadow-1 flex flex-col gap-4 p-4">
          <label className="block space-y-1 text-sm">
            <span>{L("العميل", "Customer")}</span>
            <select className="h-10 w-full rounded-md border bg-background px-3" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="phone">{L("برقم هاتفه المسجّل في مونترا", "By their Montra phone number")}</option>
              {candidates.map((c) =>
                c.kind === "JOB" ? (
                  <option key={`job:${c.jobId}`} value={`job:${c.jobId}`}>
                    {L("طلب", "Job")} {c.reference} — {c.title} {c.category ? `(${name(c.category)})` : ""}
                  </option>
                ) : (
                  <option key={`reveal:${c.revealId}`} value={`reveal:${c.revealId}`}>
                    {L("عميل تواصل معك من ملفك في", "A customer who contacted you on")} {new Date(c.contactedAt).toLocaleDateString("en-GB")}
                  </option>
                ),
              )}
            </select>
          </label>
          {target === "phone" && <Input dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" value={f.customerPhone} onChange={set("customerPhone")} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm"><span>{L("عدد المصاعد", "Elevators")}</span><Input type="number" min={1} max={200} value={f.elevatorsCount} onChange={set("elevatorsCount")} /></label>
            <label className="space-y-1 text-sm"><span>{L("الماركة (اختياري)", "Brand (optional)")}</span><Input value={f.brand} onChange={set("brand")} /></label>
            <label className="space-y-1 text-sm sm:col-span-2"><span>{L("عنوان المبنى", "Building address")}</span><Input value={f.buildingAddress} onChange={set("buildingAddress")} /></label>
            <label className="space-y-1 text-sm"><span>{L("السعر الشهري", "Monthly price")}</span><Input dir="ltr" inputMode="decimal" value={f.monthlyPrice} onChange={set("monthlyPrice")} /></label>
            <label className="space-y-1 text-sm"><span>{L("زيارات شهريًا", "Visits per month")}</span><Input type="number" min={1} max={8} value={f.visitsPerMonth} onChange={set("visitsPerMonth")} /></label>
            <label className="space-y-1 text-sm"><span>{L("المدة (شهور)", "Term (months)")}</span><Input type="number" min={1} max={36} value={f.months} onChange={set("months")} /></label>
            <label className="space-y-1 text-sm"><span>{L("تاريخ البدء", "Start date")}</span><Input type="date" value={f.startDate} onChange={set("startDate")} /></label>
          </div>
          <Textarea placeholder={L("الشروط (ما يشمله العقد، قطع الغيار، الطوارئ…)", "Terms (what is included, spare parts, emergencies…)")} value={f.terms} onChange={set("terms")} />
          <Button onClick={submit} disabled={busy || !valid}>{busy && <Loader2 className="animate-spin" />}{L("إرسال العرض", "Send the offer")}</Button>
        </section>
      )}

      {!items && <RowsSkeleton rows={3} />}
      {items?.length === 0 && <section className="rounded-lg bg-card shadow-1 p-6 text-center text-muted-foreground">{L("لا توجد عقود بعد.", "No contracts yet.")}</section>}
      <ul className="space-y-3">
        {items?.map((c) => (
          <li key={c.id}>
            <ContractRow c={c} href={`/provider/contracts/${c.id}`} party={c.buildingAddress} />
          </li>
        ))}
      </ul>
    </div>
  );
}
