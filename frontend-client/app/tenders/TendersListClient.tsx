"use client";

import { WorkDoor } from "@/components/account/WorkDoor";
import { OrdersSwitch } from "@/components/layout/OrdersSwitch";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Briefcase, ChevronLeft, ChevronRight, FileText, Plus } from "lucide-react";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { ErrorState, OfflineBanner, StateView } from "@/components/v2/StateView";
import { TenderListSkeleton, tenderFloor } from "@/components/tenders/flows";
import { useFlows } from "@/lib/i18n/flows";
import { proRole } from "@/lib/home/pro";
import { useAuthStore } from "@/lib/store/auth.store";
import { tendersApi } from "@/lib/tenders/api";
import type { MyTenderRow } from "@/lib/tenders/types";
import { FeatureScene } from "@/components/motion/FeatureScene";
import { TenderStatusBadge, apiError, useTenders } from "@/components/tenders/shared";

/**
 * The customer's tenders, newest first. The scene and the explanation are for someone who has
 * none yet; whoever has one sees their own right under the title. A company also bids on other
 * people's: that door is on top for it, at the end for a customer, and not there for a technician.
 */
export function TendersListClient() {
  const { L, ar, left, day, n } = useTenders();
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
  /** «متبقٍ يومان» while it receives bids, «آخر موعد …» before it is published, «أُغلقت …» after. */
  const when = (t: MyTenderRow) => {
    if (t.status === "OPEN") return left(t.deadline);
    if (t.status === "DRAFT" || t.status === "PENDING_PAYMENT") return `${L("آخر موعد", "Deadline")} ${day(t.deadline)}`;
    return `${L("أُغلقت", "Closed")} ${day(t.deadline)}`;
  };
  const trade = proRole(user);
  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-4 lg:gap-6 lg:py-10">
      <OrdersSwitch active="tenders" />
      {trade === "COMPANY" ? (
        <WorkDoor
          href="/provider/tenders"
          icon={Briefcase}
          title={L("مناقصات العملاء المفتوحة", "Customers’ open tenders")}
          body={L("قدّم عرض شركتك على مشروعات التركيب والصيانة والتوريد", "Bid on installation, maintenance and supply projects")}
        />
      ) : null}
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
      </header>

      <OfflineBanner />
      {error && !items ? (
        <ErrorState message={error} onRetry={() => { setError(null); setTick((n) => n + 1); }} />
      ) : !items ? (
        <TenderListSkeleton />
      ) : items.length === 0 ? (
        <>
          <p className="m-0 text-sm leading-relaxed text-muted-foreground">
            {L(
              "اطرح مشروع تركيب أو صيانة أو توريد على الشركات الموثّقة. العروض مغلقة حتى الموعد النهائي، ثم تقارن بينها وتختار بنفسك.",
              "Put an installation, maintenance or supply project to verified companies. Bids stay sealed until the deadline; then you compare and choose.",
            )}
          </p>
          {/* publish → sealed bids → open → rank → award */}
          <FeatureScene scene="tenders" />
          <StateView icon={<FileText strokeWidth={1.75} />} title={f.tender.emptyTitle} body={f.tender.emptyBody} className="rounded-lg bg-card shadow-1" />
        </>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {items.map((t, i) => {
            const floor = tenderFloor(t.status, false);
            return (
              <li key={t.id} className="v2-rise" style={{ ["--i" as string]: i }}>
                <Link href={`/tenders/${t.id}`} className="focus-ring flex items-center gap-3 rounded-lg bg-card p-4 shadow-1 transition-shadow duration-200 hover:shadow-2">
                  <span className="flex min-w-0 flex-1 flex-col gap-2">
                    <span className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{t.title}</span>
                      <TenderStatusBadge status={t.status} />
                    </span>
                    {floor !== null && <FloorIndicator current={floor} floors={f.tender.floors} size="sm" calm offTone="divider" label={f.tender.floorsLabel} />}
                    <span className="text-[13px] text-muted-foreground">
                      {[when(t), n.bids(t.bidsCount), t.participantsCount ? n.companies(t.participantsCount) : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {user && !trade ? (
        <Link href="/provider/tenders" className="focus-ring inline-flex min-h-11 items-center gap-2 self-start rounded-xs text-sm font-semibold text-action-text">
          <Briefcase aria-hidden className="size-5" strokeWidth={1.75} />
          {L("هل أنت شركة؟ تصفّح المناقصات المفتوحة", "A company? Browse open tenders")}
        </Link>
      ) : null}
    </div>
  );
}
