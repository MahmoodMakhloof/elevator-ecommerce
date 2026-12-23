"use client";

/** «تعمل الآن باسم …»: shown while a Montra admin works as this business (GET /auth/me → actingAdmin). */
import { useEffect, useState } from "react";
import { UserCog } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";

export function ActingBar() {
  const user = useAuthStore((s) => s.user);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const { locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const acting = user?.actingAdmin;
  const id = user?.id;
  const until = acting?.until;

  // Another tab may have switched business, or the two hours may have passed: never show a stale name.
  useEffect(() => {
    if (!acting) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      await checkAuth();
      const me = useAuthStore.getState().user;
      if (me?.id !== id || !me?.actingAdmin) window.location.reload();
    };
    document.addEventListener("visibilitychange", check);
    const left = until ? new Date(until).getTime() - Date.now() : 0;
    const timer = left > 0 ? setTimeout(() => window.location.reload(), left + 1000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", check);
      if (timer) clearTimeout(timer);
    };
  }, [acting, id, until, checkAuth]);

  if (!acting || !user) return null;
  const ar = locale === "ar";

  const end = async () => {
    setBusy(true);
    try {
      await apiClient.logout();
      window.location.assign("/dashboard");
    } catch {
      setBusy(false);
      toast.error(ar ? "لم تنته الجلسة، حاول مرة أخرى" : "The session did not end, try again");
    }
  };

  return (
    <div role="status" className="flex h-12 items-center gap-3 border-b border-warning bg-warning-soft px-4 text-sm font-medium text-foreground sm:px-6">
      <UserCog aria-hidden className="size-5 shrink-0" />
      <p className="m-0 min-w-0 flex-1 truncate">
        {ar ? "تعمل الآن باسم " : "Working as "}
        <b>{user.name}</b>
        {user.loginPhone ? <> · <bdi dir="ltr">{user.loginPhone}</bdi></> : null}
      </p>
      <Button size="sm" variant="outline" onClick={end} disabled={busy}>
        {ar ? "إنهاء" : "End"}
      </Button>
    </div>
  );
}
