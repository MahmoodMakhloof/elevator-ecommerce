"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { PartRequestStatus, PartRequestSummary } from "@/lib/market/types";
import { apiError, useMarket } from "@/components/market/shared";

export function StatusBadge({ status }: { status: PartRequestStatus }) {
  const { L } = useMarket();
  const map: Record<PartRequestStatus, [string, string, "success" | "secondary" | "warning" | "outline"]> = {
    OPEN: ["يستقبل عروض", "Receiving offers", "success"],
    CLOSED: ["مغلق", "Closed", "secondary"],
    EXPIRED: ["انتهى", "Expired", "outline"],
    CANCELLED: ["ملغي", "Cancelled", "outline"],
  };
  const [ar, en, v] = map[status];
  return <Badge variant={v}>{L(ar, en)}</Badge>;
}

export function MyRequestsClient() {
  const { L, money, place, ago } = useMarket();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [items, setItems] = useState<PartRequestSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/market/requests");
  }, [sessionState, router]);

  useEffect(() => {
    if (!user) return;
    apiClient
      .getMyPartRequests()
      .then((r) => setItems(r.items))
      .catch((err) => setError(apiError(err, L("تعذّر تحميل الطلبات", "Could not load requests"))));
  }, [user, L]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{L("طلبات القطع", "Part requests")}</h1>
        <Button asChild variant="electric">
          <Link href="/market">
            <Plus />
            {L("طلب جديد", "New request")}
          </Link>
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!items && !error && <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />}
      {items?.length === 0 && (
        <Card className="p-8 text-center">
          <p className="mb-4 text-muted-foreground">{L("لم ترسل أي طلب بعد.", "You have not sent any request yet.")}</p>
          <Button asChild variant="electric">
            <Link href="/market">{L("اطلب أول قطعة", "Ask for your first part")}</Link>
          </Button>
        </Card>
      )}

      <ul className="space-y-3">
        {items?.map((r) => (
          <li key={r.id}>
            <Link href={`/market/requests/${r.id}`} className="block">
              <Card className="flex gap-4 p-4 transition-colors hover:bg-muted/40">
                {r.images?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.images[0]} alt="" className="size-16 shrink-0 rounded-md object-cover" />
                ) : (
                  <span className="size-16 shrink-0 rounded-md bg-muted" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-semibold">{r.title}</p>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {r.reference} · {place(r)} · {ago(r.createdAt)}
                    {(r.lineCount ?? 1) > 1 && <> · {L(`عدد البنود: ${r.lineCount}`, `${r.lineCount} items`)}</>}
                  </p>
                  <p className="text-sm">
                    {r.offersCount > 0 ? (
                      <>
                        <span className="font-semibold text-electric">
                          {L(`${r.offersCount} عرض`, `${r.offersCount} offers`)}
                        </span>
                        {r.bestPrice != null && (
                          <span className="text-muted-foreground">
                            {" "}
                            · {L("أقل سعر", "best")} {money(r.bestPrice, r.country.currency, r.country.currencyDecimals)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">{L("في انتظار العروض", "Waiting for offers")}</span>
                    )}
                  </p>
                </div>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
