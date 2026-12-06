"use client";

/** OWNER: agent "COMPLETE-SERVICES". «عقودي»: maintenance contracts offered to me (offers, active, past). */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { contractsApi, type Contract } from "../_lib/contracts";
import { ContractStatusBadge } from "../_ui/trust";

/** One line per contract (shared with the provider list). */
export function ContractRow({ c, href, party }: { c: Contract; href: string; party: string }) {
  const { L, money } = useMarket();
  return (
    <Link href={href} className="block">
      <Card className="space-y-1 p-4 transition-colors hover:bg-muted/40">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">{party}</p>
          <ContractStatusBadge status={c.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {c.reference} · {c.buildingAddress}
        </p>
        <p className="text-sm">
          {L(`${c.elevatorsCount} مصعد · ${c.visitsPerMonth} زيارة شهريًا · ${c.months} شهرًا`, `${c.elevatorsCount} elevator(s) · ${c.visitsPerMonth} visit(s)/month · ${c.months} months`)} ·{" "}
          {money(c.monthlyPrice, c.currency, c.currencyDecimals)} {L("شهريًا", "/ month")}
        </p>
        {c.status === "ACTIVE" && (
          <p className="text-xs text-muted-foreground">
            {L("زيارات مؤكدة", "Confirmed visits")}: {c.summary.confirmed}/{c.summary.total}
            {c.summary.logged > 0 && ` · ${L("بانتظار التأكيد", "awaiting confirmation")}: ${c.summary.logged}`}
            {c.summary.nextDue && ` · ${L("الزيارة القادمة", "next visit")}: ${new Date(c.summary.nextDue).toLocaleDateString("en-GB")}`}
          </p>
        )}
      </Card>
    </Link>
  );
}

export function ContractsClient() {
  const { L } = useMarket();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [items, setItems] = useState<Contract[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/technicians/contracts");
  }, [sessionState, router]);
  useEffect(() => {
    if (!user) return;
    contractsApi
      .mine()
      .then((r) => setItems(r.items))
      .catch((err) => setError(apiError(err, L("تعذّر تحميل العقود", "Could not load contracts"))));
  }, [user, L]);

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold">{L("عقودي", "My contracts")}</h1>
      <p className="text-sm text-muted-foreground">
        {L(
          "عقود صيانة المصاعد التي يعرضها عليك الفنيون والشركات: تقبلها هنا، وتتابع جدول الزيارات وتؤكد كل زيارة. الدفع يتم مباشرةً بينكما.",
          "Elevator maintenance contracts offered by technicians and companies: accept here, follow the visit schedule and confirm each visit. Payment is made directly between you.",
        )}
      </p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!items && !error && <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />}
      {items?.length === 0 && (
        <Card className="p-8 text-center text-muted-foreground">
          {L("لا توجد عقود بعد. اطلب فنيًا للصيانة، ويمكنه أن يعرض عليك عقدًا شهريًا.", "No contracts yet. Request a maintenance technician; they can offer you a monthly contract.")}{" "}
          <Link className="text-primary underline" href="/technicians/request">{L("اطلب فني", "Request a technician")}</Link>
        </Card>
      )}
      <ul className="space-y-3">
        {items?.map((c) => (
          <li key={c.id}>
            <ContractRow c={c} href={`/technicians/contracts/${c.id}`} party={c.provider.displayName} />
          </li>
        ))}
      </ul>
    </div>
  );
}
