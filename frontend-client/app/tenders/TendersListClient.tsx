"use client";

import { OrdersSwitch } from "@/components/layout/OrdersSwitch";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Briefcase, ChevronLeft, ChevronRight, FileText, Plus } from "lucide-react";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { ErrorState, OfflineBanner, StateView } from "@/components/v2/StateView";
import { TenderListSkeleton, tenderFloor } from "@/components/tenders/flows";
import { useFlows } from "@/lib/i18n/flows";
import { useAuthStore } from "@/lib/store/auth.store";
import { tendersApi } from "@/lib/tenders/api";
import type { MyTenderRow } from "@/lib/tenders/types";
import { FeatureScene } from "@/components/motion/FeatureScene";
import { TenderStatusBadge, apiError, useTenders } from "@/components/tenders/shared";
import { arOffers } from "@/lib/i18n/plural";

/** The customer's tenders, newest first. */
export function TendersListClient() {
  const { L, ar, left, date } = useTenders();
  const f = useFlows();
  const [tick, setTick] = useState(0);
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [items, setItems] = useState<MyTenderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/tenders");
  }, [sessionState, router]);

  useEffect(() => {
    if (!user) return;
    tendersApi
      .mine()
      .then((r) => setItems(r.items))
      .catch((err) => setError(apiError(err, L("تعذّر تحميل المناقصات", "Could not load tenders"))));
  }, [user, L, tick]);

  const Chevron = ar ? ChevronLeft : ChevronRight;
  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 lg:py-10">
      <OrdersSwitch active="tenders" />
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h1 className="m-0 text-2xl font-bold leading-[1.35]">{f.tender.myTenders}</h1>
          <Link
            href="/tenders/new"
            className="focus-ring press flex h-12 shrink-0 items-center gap-2 rounded-md bg-action px-4 text-[15px] font-semibold text-action-foreground hover:bg-action-hover"
          >
            <Plus aria-hidden className="size-5" strokeWidth={1.75} />
            {f.tender.newTender}
          </Link>
        </div>
        <p className="m-0 text-sm leading-relaxed text-muted-foreground">
          {L(
            "اطرح مشروع تركيب أو صيانة أو توريد على الشركات الموثّقة. العروض مغلقة حتى الموعد النهائي، ثم تقارن بينها وتختار بنفسك.",
            "Put an installation, maintenance or supply project to verified companies. Bids stay sealed until the deadline; then you compare and choose.",
          )}
        </p>
        <Link href="/provider/tenders" className="focus-ring inline-flex min-h-11 items-center gap-2 self-start rounded-xs text-sm font-semibold text-action-text">
          <Briefcase aria-hidden className="size-5" strokeWidth={1.75} />
          {L("هل أنت شركة؟ تصفّح المناقصات المفتوحة", "A company? Browse open tenders")}
        </Link>
      </header>

      {/* The flagship scene: publish → sealed bids → open → rank → award. */}
      <FeatureScene scene="tenders" />

      <OfflineBanner />
      {error && !items ? (
        <ErrorState message={error} onRetry={() => { setError(null); setTick((n) => n + 1); }} />
      ) : !items ? (
        <TenderListSkeleton />
      ) : items.length === 0 ? (
        <StateView icon={<FileText strokeWidth={1.75} />} title={f.tender.emptyTitle} body={f.tender.emptyBody} className="rounded-lg bg-card shadow-1" />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {items.map((t, i) => {
            const floor = tenderFloor(t.status, false);
            return (
              <li key={t.id} className="v2-rise" style={{ ["--i" as string]: i }}>
                <Link href={`/tenders/${t.id}`} className="focus-ring flex items-center gap-3 rounded-lg bg-card p-4 shadow-1 transition-shadow duration-200 hover:shadow-2">
                  <span className="flex min-w-0 flex-1 flex-col gap-2">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[15px] font-medium">{t.title}</span>
                      <TenderStatusBadge status={t.status} />
                    </span>
                    {floor !== null && <FloorIndicator current={floor} floors={f.tender.floors} size="sm" calm offTone="divider" label={f.tender.floorsLabel} />}
                    <span className="text-[13px] text-muted-foreground">
                      <bdi dir="ltr" className="tabular">{t.reference}</bdi> · {t.status === "OPEN" ? left(t.deadline) : date(t.deadline)} ·{" "}
                      {L(arOffers(t.bidsCount), `${t.bidsCount} bids`)}
                    </span>
                  </span>
                  <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
