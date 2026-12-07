"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Loader2, PackageSearch } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useV10 } from "@/lib/i18n/v10";
import { ErrorState, SignInState, StateView } from "@/components/v2/StateView";

type Found = "orders" | "cabin-orders";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const status = (err: unknown) => (err as { response?: { status?: number } })?.response?.status;

/** The store order first, then the cabin order; 403/404 on both → not found. */
async function resolve(id: string): Promise<Found | null> {
  try {
    await apiClient.getOrder(id);
    return "orders";
  } catch (err) {
    const s = status(err);
    if (s !== 403 && s !== 404 && s !== 400) throw err;
  }
  try {
    await apiClient.getCabinOrder(id);
    return "cabin-orders";
  } catch (err) {
    const s = status(err);
    if (s === 403 || s === 404 || s === 400) return null;
    throw err;
  }
}

export function GoOrderClient() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const c = useV10();
  const { sessionState } = useAuthStore();
  const [state, setState] = useState<"loading" | "missing" | "error">("loading");

  const run = useCallback(() => {
    if (!id || !UUID.test(id)) {
      setState("missing");
      return;
    }
    setState("loading");
    resolve(id)
      .then((where) => (where ? router.replace(`/${where}/${encodeURIComponent(id)}`) : setState("missing")))
      .catch(() => setState("error"));
  }, [id, router]);

  useEffect(() => {
    if (sessionState === "authenticated") run();
  }, [sessionState, run]);

  if (sessionState === "anonymous") return <SignInState redirect={`/go/order/${id ?? ""}`} />;
  return (
    <div data-v2 className="mx-auto flex min-h-[60dvh] max-w-xl items-center justify-center px-4">
      {state === "missing" ? (
        <StateView
          icon={<PackageSearch strokeWidth={1.75} />}
          title={c.go.notFound}
          body={c.go.notFoundBody}
          action={
            <Link href="/orders" className="focus-ring press flex h-12 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">
              {c.go.myOrders}
            </Link>
          }
        />
      ) : state === "error" ? (
        <ErrorState onRetry={run} />
      ) : (
        <p role="status" aria-busy className="m-0 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 aria-hidden className="size-5 animate-spin" />
          {c.go.finding}
        </p>
      )}
    </div>
  );
}
