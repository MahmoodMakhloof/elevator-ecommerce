"use client";

/** OWNER: agent "PROVIDERS". Loads GET /provider/me once and handles signed-out / not verified / no profile. */

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Images, UserPlus } from "lucide-react";
import { VerifyCard } from "@/components/account/VerifyCard";
import { ErrorState, StateView } from "@/components/v2/StateView";
import { RowsSkeleton } from "../technicians/_ui/list";
import { useProStatus } from "@/lib/hooks/useProStatus";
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

/**
 * No jobs arrive before an admin approves: a technician or a company gets its VerifyCard (apply,
 * under review, turned down) and may add photos of past work meanwhile, which admins see with the
 * application; a customer account gets the way to apply.
 */
function NotVerified() {
  const { L } = useMarket();
  const pro = useProStatus();
  if (!pro.role) {
    return (
      <StateView
        className="mx-4 my-8 max-w-xl rounded-lg bg-card shadow-1 sm:mx-auto"
        icon={<BadgeCheck strokeWidth={1.75} />}
        title={<span role="heading" aria-level={1}>{L("طلبات الشغل للفنيين والشركات", "Jobs are for technicians and companies")}</span>}
        body={L("تعمل في المصاعد؟ قدّم مستنداتك، وبعد المراجعة تصلك طلبات العملاء القريبة منك.", "Do you work with elevators? Send your documents, and after the review customer requests near you reach you.")}
        action={<Link href="/profile/verification" className={CTA}>{L("وثّق حسابك", "Verify my account")}</Link>}
      />
    );
  }
  return (
    <div data-v2 className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-6 lg:py-10">
      <h1 className="m-0 text-2xl font-bold leading-[1.35]">{L("طلبات الشغل وعروضي", "Jobs and my offers")}</h1>
      <VerifyCard pro={pro} className="lg:flex-col lg:items-stretch lg:gap-4" />
      {pro.ready && pro.state !== "pending" ? (
        <Link
          href="/provider/works"
          className="focus-ring press flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-action! px-5 text-[15px] font-semibold text-action-text hover:bg-action-soft"
        >
          <Images aria-hidden className="size-5" strokeWidth={1.75} />
          {L("أضف صور أعمالك السابقة", "Add photos of your past work")}
        </Link>
      ) : null}
    </div>
  );
}

/** Renders children only once the provider has a profile; otherwise the right prompt. */
export function ProviderGate({ me, error, children, allowNoProfile }: { me: MyProvider | null; error: string | null; children: ReactNode; allowNoProfile?: boolean }) {
  const { L } = useMarket();
  if (error && !me) return <ErrorState className="mx-auto max-w-xl" message={error} onRetry={() => window.location.reload()} />;
  if (!me) return <div aria-busy className="mx-auto flex max-w-4xl flex-col gap-3 px-4 py-8"><div className="skeleton h-20 rounded-lg" /><RowsSkeleton /></div>;
  if (!me.eligible) return <NotVerified />;
  if (!me.profile && !allowNoProfile) {
    return (
      <StateView
        className="mx-4 my-8 max-w-xl rounded-lg bg-card shadow-1 sm:mx-auto"
        icon={<UserPlus strokeWidth={1.75} />}
        title={<span role="heading" aria-level={1}>{L("أنشئ ملفك لتستقبل الطلبات", "Create your profile to receive jobs")}</span>}
        body={L("اختر خدماتك ومناطق عملك، وسيظهر ملفك في دليل الفنيين وتصلك طلبات العملاء.", "Choose your services and regions; your profile joins the directory and customer requests reach you.")}
        action={<Link href="/provider/profile" className={CTA}>{L("أنشئ الملف", "Create profile")}</Link>}
      />
    );
  }
  return <>{children}</>;
}
