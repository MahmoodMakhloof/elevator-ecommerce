"use client";

/** OWNER: agent "PROVIDERS". Loads GET /provider/me once and handles signed-out / not verified / no profile. */

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, UserPlus } from "lucide-react";
import { ErrorState, StateView } from "@/components/v2/StateView";
import { RowsSkeleton } from "../technicians/_ui/list";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type MyProvider } from "../technicians/_lib/api";

export function useMyProvider(returnTo: string) {
  const router = useRouter();
  const { L } = useMarket();
  const { user, sessionState } = useAuthStore();
  const [me, setMe] = useState<MyProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=${encodeURIComponent(returnTo)}`);
  }, [sessionState, router, returnTo]);
  const reload = useCallback(() => {
    servicesApi
      .me()
      .then(setMe)
      .catch((err) => setError(apiError(err, L("تعذّر تحميل بياناتك", "Could not load your data"))));
  }, [L]);
  useEffect(() => {
    if (user) reload();
  }, [user, reload]);
  return { me, error, reload, setMe };
}

const CTA = "focus-ring press flex h-12 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover";

/** Renders children only once the provider has a profile; otherwise the right prompt. */
export function ProviderGate({ me, error, children, allowNoProfile }: { me: MyProvider | null; error: string | null; children: ReactNode; allowNoProfile?: boolean }) {
  const { L } = useMarket();
  if (error && !me) return <ErrorState className="mx-auto max-w-xl" message={error} onRetry={() => window.location.reload()} />;
  if (!me) return <div aria-busy className="mx-auto flex max-w-4xl flex-col gap-3 px-4 py-8"><div className="skeleton h-20 rounded-lg" /><RowsSkeleton /></div>;
  if (!me.eligible) {
    return (
      <StateView
        className="mx-auto my-8 max-w-xl rounded-lg bg-card shadow-1"
        icon={<BadgeCheck strokeWidth={1.75} />}
        title={<span role="heading" aria-level={1}>{L("وثّق حسابك أولًا", "Verify your account first")}</span>}
        body={L("خدمات مونترا متاحة للفنيين والشركات الموثّقين.", "Montra services are for verified technicians and companies.")}
        action={<Link href="/profile/verification" className={CTA}>{L("وثّق حسابك", "Verify my account")}</Link>}
      />
    );
  }
  if (!me.profile && !allowNoProfile) {
    return (
      <StateView
        className="mx-auto my-8 max-w-xl rounded-lg bg-card shadow-1"
        icon={<UserPlus strokeWidth={1.75} />}
        title={<span role="heading" aria-level={1}>{L("أنشئ ملفك لتستقبل الطلبات", "Create your profile to receive jobs")}</span>}
        body={L("اختر خدماتك ومناطق عملك، وسيظهر ملفك في دليل الفنيين وتصلك طلبات العملاء.", "Choose your services and regions; your profile joins the directory and customer requests reach you.")}
        action={<Link href="/provider/profile" className={CTA}>{L("أنشئ الملف", "Create profile")}</Link>}
      />
    );
  }
  return <>{children}</>;
}
