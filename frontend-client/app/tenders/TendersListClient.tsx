"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Briefcase, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuthStore } from "@/lib/store/auth.store";
import { tendersApi } from "@/lib/tenders/api";
import type { MyTenderRow } from "@/lib/tenders/types";
import { FeatureScene } from "@/components/motion/FeatureScene";
import { ServiceChips, TenderStatusBadge, apiError, useTenders } from "@/components/tenders/shared";
import { RowsSkeleton } from "@/components/ui/list-page-skeleton";

/** The customer's tenders, newest first. */
export function TendersListClient() {
  const { L, left, date } = useTenders();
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
  }, [user, L]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{L("مناقصاتي", "My tenders")}</h1>
        <Button asChild variant="electric">
          <Link href="/tenders/new">
            <Plus />
            {L("مناقصة جديدة", "New tender")}
          </Link>
        </Button>
      </div>
      <p className="mb-6 text-sm text-muted-foreground">
        {L(
          "اطرح مشروع تركيب أو صيانة أو توريد على الشركات الموثّقة. العروض مغلقة حتى الموعد النهائي، ثم تقارن بينها وتختار بنفسك. مونترا ليست طرفًا في التعاقد.",
          "Put an installation, maintenance or supply project to verified companies. Bids stay sealed until the deadline; then you compare and choose. Montra is not a party to the deal.",
        )}
      </p>
      <p className="mb-6 text-sm">
        <Link href="/provider/tenders" className="inline-flex items-center gap-1 text-electric hover:underline">
          <Briefcase className="size-4" />
          {L("هل أنت شركة؟ تصفّح المناقصات المفتوحة", "A company? Browse open tenders")}
        </Link>
      </p>

      {/* The flagship scene: publish → sealed bids → open → rank → award. */}
      <FeatureScene scene="tenders" className="mb-6" />

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!items && !error && <RowsSkeleton />}
      {items?.length === 0 && (
        <Card className="p-8 text-center text-muted-foreground">{L("لم تنشئ أي مناقصة بعد.", "You have not created a tender yet.")}</Card>
      )}
      <ul className="space-y-3">
        {items?.map((t) => (
          <li key={t.id}>
            <Link href={`/tenders/${t.id}`} className="block">
              <Card className="space-y-2 p-4 transition-colors hover:bg-muted/40">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-semibold">{t.title}</p>
                  <TenderStatusBadge status={t.status} />
                </div>
                <ServiceChips services={t.services} />
                <p className="text-xs text-muted-foreground">
                  {t.reference} · {t.status === "OPEN" ? left(t.deadline) : date(t.deadline)} ·{" "}
                  {L(`${t.participantsCount} شركة منضمة · ${t.bidsCount} عرض`, `${t.participantsCount} companies · ${t.bidsCount} bids`)}
                </p>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
