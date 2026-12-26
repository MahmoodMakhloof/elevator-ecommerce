"use client";

import { useState } from "react";

import { CreditStatusBanner, type CreditProfile } from "@/components/dashboard/CreditStatusBanner";
import { FactoryHome } from "@/components/dashboard/FactoryHome";
import { GuideCard } from "@/components/dashboard/GuideCard";
import { SetupChecklist } from "@/components/dashboard/SetupChecklist";
import { SupplierHome } from "@/components/dashboard/SupplierHome";
import { VerificationStatusBanner } from "@/components/dashboard/VerificationStatusBanner";
import { useLoad } from "@/components/dashboard/use-load";
import { Interpolated, PageHeader, SegmentedControl } from "@/components/portal";
import { apiClient } from "@/lib/api/client";
import { resolveAssetUrl } from "@/lib/asset-url";
import { PERIOD_OPTIONS, type PeriodDays } from "@/lib/dashboard-metrics";
import { useI18n } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { useAuthStore } from "@/lib/store/auth.store";
import { canSeeWork, useBusinessRole } from "@/lib/business-role";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/portal";

type HomeProfile = CreditProfile & {
  isVerified?: boolean;
  companyName?: string | null;
  logo?: string | null;
  isFoundingTrader?: boolean;
  isFoundingFactory?: boolean;
};

const loadProfile = () => apiClient.getMyTraderProfile() as Promise<HomeProfile>;

export default function DashboardHomePage() {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  // The business's audience (a team member acts for a business, its own role is CUSTOMER).
  const isFactory = useAuthStore((s) => s.portalRole() === "CABIN_MANUFACTURER");
  const teamRole = useBusinessRole();
  const [period, setPeriod] = useState<PeriodDays>(30);
  // The profile only feeds the greeting and banners: if it fails the rest of
  // the page still loads (the banners just stay hidden).
  const profile = useLoad(loadProfile);

  const name = profile.data?.companyName || user?.name;
  const logo = resolveAssetUrl(profile.data?.logo);
  const periodLabels: Record<PeriodDays, string> = {
    7: t.dashboard.period7,
    30: t.dashboard.period30,
    90: t.dashboard.period90,
    365: t.dashboard.period365,
  };

  // Beside the numbers it filters, not at the top of the page.
  const periodControl = (
    <SegmentedControl
      ariaLabel={t.dashboard.periodLabel}
      value={String(period)}
      onChange={(value) => setPeriod(Number(value) as PeriodDays)}
      options={PERIOD_OPTIONS.map((days) => ({ value: String(days), label: periodLabels[days] }))}
    />
  );

  return (
    <div className="flex flex-col">
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- uploads live on the API host
              <img
                src={logo}
                alt=""
                className="size-10 shrink-0 rounded border border-border bg-card object-contain md:size-11"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : null}
            <span className="min-w-0">
              {name ? (
                // «أهلاً يا Ahmed Elevator Supplies Co.» — a Latin company name
                // inside an Arabic sentence needs isolating or the full stop
                // jumps to the wrong side.
                <Interpolated template={t.dashboard.greeting} values={{ name }} />
              ) : (
                t.dashboard.greetingFallback
              )}
              {(isFactory ? profile.data?.isFoundingFactory : profile.data?.isFoundingTrader) ? (
                <Badge variant="success" className="ms-2 align-middle">{isFactory ? t.dashboard.foundingFactory : t.dashboard.foundingPartner}</Badge>
              ) : null}
            </span>
          </span>
        }
        className="mb-4 md:mb-6"
        description={<span className="hidden sm:inline">{isFactory ? t.dashboard.subtitleFactory : t.dashboard.subtitleSupplier}</span>}
      />

      {profile.data ? (
        <div className="mb-6 flex flex-col gap-3 empty:hidden">
          <VerificationStatusBanner trader={{ isVerified: profile.data.isVerified !== false }} />
          <CreditStatusBanner trader={profile.data} attentionOnly />
        </div>
      ) : null}

      {!canSeeWork(teamRole) ? (
        // ACCOUNTS: the work widgets would only answer 403; point at the money instead.
        <EmptyState
          icon={<Wallet />}
          title={t.shell.accountsHomeTitle}
          description={t.shell.accountsHomeBody}
          action={
            <Button asChild variant="electric">
              <Link href="/dashboard/balance">{t.shell.accountsHomeCta}</Link>
            </Button>
          }
        />
      ) : (
        <>
          {/* First run: «جهّز حسابك» until company data, address, prices and WhatsApp are set (owner only). */}
          {teamRole === "OWNER" ? <SetupChecklist isFactory={isFactory} /> : null}
          {isFactory ? <FactoryHome period={period} periodControl={periodControl} /> : <SupplierHome period={period} periodControl={periodControl} />}
        </>
      )}
      <GuideCard />
    </div>
  );
}
