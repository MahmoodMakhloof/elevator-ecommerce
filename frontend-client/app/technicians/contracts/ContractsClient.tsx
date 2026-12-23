"use client";

/** OWNER: agent "COMPLETE-SERVICES". «عقودي»: maintenance contracts offered to me (offers, active, past). */

import { WorkDoor } from "@/components/account/WorkDoor";
import { OrdersSwitch } from "@/components/layout/OrdersSwitch";
import { isProvider } from "@/lib/home/pro";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, FileSignature } from "lucide-react";
import { ListState, ROW } from "../_ui/list";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { contractsApi, type Contract } from "../_lib/contracts";
import { ContractStatusBadge } from "../_ui/trust";
import { arMonths } from "@/lib/i18n/plural";

/** One line per contract (shared with the provider list). */
export function ContractRow({ c, href, party }: { c: Contract; href: string; party: string }) {
  const { L, ar, money } = useMarket();
  const Chevron = ar ? ChevronLeft : ChevronRight;
  return (
    <Link href={href} className={ROW}>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-[15px] font-medium">{party}</span>
          <ContractStatusBadge status={c.status} />
        </span>
        <span className="text-[13px] text-muted-foreground">
          <bdi dir="ltr" className="tabular">{c.reference}</bdi> · {c.buildingAddress}
        </span>
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
          <span>{L(`المصاعد: ${c.elevatorsCount} · الزيارات شهريًا: ${c.visitsPerMonth} · المدة: ${arMonths(c.months)}`, `Elevators: ${c.elevatorsCount} · Visits per month: ${c.visitsPerMonth} · Months: ${c.months}`)}</span>
          <span className="font-bold">
            <bdi dir="ltr" className="tabular">{money(c.monthlyPrice, c.currency, c.currencyDecimals)}</bdi>{" "}
            <span className="text-xs font-normal text-muted-foreground">{L("شهريًا", "/ month")}</span>
          </span>
        </span>
        {c.status === "ACTIVE" && (
          <span className="text-xs text-muted-foreground">
            {L("زيارات مؤكدة", "Confirmed visits")}: <span className="tabular">{c.summary.confirmed}/{c.summary.total}</span>
            {c.summary.logged > 0 && ` · ${L("بانتظار التأكيد", "awaiting confirmation")}: ${c.summary.logged}`}
            {c.summary.nextDue && ` · ${L("الزيارة القادمة", "next visit")}: ${new Date(c.summary.nextDue).toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-GB")}`}
          </span>
        )}
      </span>
      <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
    </Link>
  );
}

export function ContractsClient() {
  const { L } = useMarket();
  const [tick, setTick] = useState(0);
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
  }, [user, L, tick]);

  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:py-10">
      <OrdersSwitch active="contracts" />
      {isProvider(user) && user?.proType === "COMPANY" ? (
        <WorkDoor
          href="/provider/contracts"
          icon={FileSignature}
          title={L("عقود شركتك مع العملاء", "Your company’s contracts")}
          body={L("العقود التي عرضتها، والزيارات القادمة", "The contracts you offered and the next visits")}
        />
      ) : null}
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-2xl font-bold leading-[1.35]">{L("عقود الصيانة", "Maintenance contracts")}</h1>
        <p className="m-0 text-sm leading-relaxed text-muted-foreground">
          {L(
            "عقود صيانة المصاعد التي تعرضها عليك الشركات: تقبلها هنا، وتتابع جدول الزيارات وتؤكد كل زيارة. الدفع يتم مباشرةً بينكما.",
            "Elevator maintenance contracts offered by companies: accept here, follow the visit schedule and confirm each visit. Payment is made directly between you.",
          )}
        </p>
      </header>
      <ListState
        loading={!items}
        error={error}
        onRetry={() => { setError(null); setTick((n) => n + 1); }}
        empty={items?.length === 0}
        emptyIcon={<FileSignature strokeWidth={1.75} />}
        emptyTitle={L("لا توجد عقود بعد", "No contracts yet")}
        emptyBody={L("اطلب شركة صيانة، ويمكنها أن تعرض عليك عقدًا شهريًا.", "Request a maintenance company; it can offer you a monthly contract.")}
        emptyAction={
          <Link className="focus-ring press flex h-12 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground" href="/technicians/request">
            {L("اطلب شركة صيانة", "Request a maintenance company")}
          </Link>
        }
      >
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {items?.map((c, i) => (
            <li key={c.id} className="v2-rise" style={{ ["--i" as string]: i }}>
              <ContractRow c={c} href={`/technicians/contracts/${c.id}`} party={c.provider.displayName} />
            </li>
          ))}
        </ul>
      </ListState>
    </div>
  );
}
