"use client";

import { RoleGate } from "@/components/RoleGate";
import { useLoad } from "@/components/dashboard/use-load";
import { TrustCard } from "@/components/trust/TrustCard";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";

type FoundingFlags = { isFoundingTrader?: boolean; isFoundingFactory?: boolean };
const loadFlags = () => apiClient.getMyTraderProfile() as Promise<FoundingFlags>;

/** Trust profile: what customers and other users see about this account (ratings, verifications, confirmed deals, upheld reports). */
export default function Page() {
  const { t } = useI18n();
  const isFactory = useAuthStore((s) => s.portalRole() === "CABIN_MANUFACTURER");
  const flags = useLoad(loadFlags);
  const founding = isFactory ? flags.data?.isFoundingFactory : flags.data?.isFoundingTrader;

  return (
    <RoleGate allow={["TRADER", "CABIN_MANUFACTURER"]}>
      <div className="mx-auto max-w-3xl space-y-3 p-4">
        {founding ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card px-4 py-3">
            <Badge variant="success">{isFactory ? t.dashboard.foundingFactory : t.dashboard.foundingPartner}</Badge>
            <span className="text-sm text-muted-foreground">{t.dashboard.foundingNote}</span>
          </div>
        ) : null}
        <TrustCard target={{ by: "me" }} showError />
      </div>
    </RoleGate>
  );
}
