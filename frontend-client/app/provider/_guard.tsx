"use client";

/** OWNER: agent "PROVIDERS". Loads GET /provider/me once and handles signed-out / not verified / no profile. */

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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

/** Renders children only once the provider has a profile; otherwise the right prompt. */
export function ProviderGate({ me, error, children, allowNoProfile }: { me: MyProvider | null; error: string | null; children: ReactNode; allowNoProfile?: boolean }) {
  const { L } = useMarket();
  if (error) return <p className="mx-auto max-w-3xl px-4 py-8 text-destructive">{error}</p>;
  if (!me) return <Loader2 className="mx-auto my-16 size-6 animate-spin text-muted-foreground" />;
  if (!me.eligible) {
    return (
      <Card className="mx-auto my-8 max-w-xl space-y-3 p-6 text-center">
        <h1 className="text-lg font-bold">{L("وثّق حسابك أولًا", "Verify your account first")}</h1>
        <p className="text-sm text-muted-foreground">{L("خدمات مونترا متاحة للفنيين والشركات الموثّقين.", "Montra services are for verified technicians and companies.")}</p>
        <Button asChild>
          <Link href="/profile/verification">{L("توثيق الحساب", "Verify my account")}</Link>
        </Button>
      </Card>
    );
  }
  if (!me.profile && !allowNoProfile) {
    return (
      <Card className="mx-auto my-8 max-w-xl space-y-3 p-6 text-center">
        <h1 className="text-lg font-bold">{L("أنشئ ملفك لتستقبل الطلبات", "Create your profile to receive jobs")}</h1>
        <p className="text-sm text-muted-foreground">
          {L("اختر خدماتك ومناطق عملك، وسيظهر ملفك في دليل الفنيين وتصلك طلبات العملاء.", "Choose your services and regions; your profile joins the directory and customer requests reach you.")}
        </p>
        <Button asChild variant="electric">
          <Link href="/provider/profile">{L("إنشاء الملف", "Create profile")}</Link>
        </Button>
      </Card>
    );
  }
  return <>{children}</>;
}
