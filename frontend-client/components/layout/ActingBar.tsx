"use client";

/**
 * «تعمل الآن باسم …»: shown on every page while a Montra admin works as this customer
 * (GET /auth/me → actingAdmin). Ending drops only that session: the admin's own one comes back.
 */
import { useEffect, useState } from "react";
import { UserCog } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCartStore } from "@/lib/store/cart.store";
import { useI18n } from "@/lib/i18n";

const CART_OF = "montra.acting-cart";

export function ActingBar() {
  const user = useAuthStore((s) => s.user);
  const fetchUser = useAuthStore((s) => s.fetchUser);
  const { locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const acting = user?.actingAdmin;
  const id = user?.id;
  const until = acting?.until;

  // The cart lives in this browser: never carry one person's lines into another's order.
  useEffect(() => {
    if (!acting || !id) return;
    try {
      if (sessionStorage.getItem(CART_OF) === id) return;
      sessionStorage.setItem(CART_OF, id);
    } catch {
      /* storage unavailable: clear anyway */
    }
    useCartStore.getState().clearCart();
  }, [acting, id]);

  // Another tab may have switched customer, or the two hours may have passed: never show a stale name.
  useEffect(() => {
    if (!acting) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const me = await fetchUser();
      if (me?.id !== id || !me?.actingAdmin) window.location.reload();
    };
    document.addEventListener("visibilitychange", check);
    const left = until ? new Date(until).getTime() - Date.now() : 0;
    const timer = left > 0 ? setTimeout(() => window.location.reload(), left + 1000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", check);
      if (timer) clearTimeout(timer);
    };
  }, [acting, id, until, fetchUser]);

  // The sticky site header sits right under the bar.
  useEffect(() => {
    if (!acting) return;
    document.documentElement.style.setProperty("--acting-h", "48px");
    return () => {
      document.documentElement.style.removeProperty("--acting-h");
    };
  }, [acting]);

  if (!acting || !user) return null;
  const ar = locale === "ar";

  const end = async () => {
    setBusy(true);
    try {
      await apiClient.logout();
      useCartStore.getState().clearCart();
      sessionStorage.removeItem(CART_OF);
      window.location.assign("/");
    } catch {
      setBusy(false);
      toast.error(ar ? "لم تنته الجلسة، حاول مرة أخرى" : "The session did not end, try again");
    }
  };

  return (
    <div role="status" className="sticky top-0 z-[60] flex h-12 items-center gap-3 bg-signal px-4 text-sm font-medium text-signal-foreground">
      <UserCog aria-hidden className="size-5 shrink-0" />
      <p className="m-0 min-w-0 flex-1 truncate">
        {ar ? "تعمل الآن باسم " : "Working as "}
        {user.name ? <b>{user.name}</b> : null}
        {user.loginPhone ? <>{user.name ? " · " : ""}<bdi dir="ltr" className={user.name ? undefined : "font-bold"}>{user.loginPhone}</bdi></> : null}
      </p>
      <button type="button" onClick={end} disabled={busy} className="focus-ring h-9 shrink-0 rounded-md bg-ink px-3 text-[13px] font-semibold text-ink-foreground disabled:opacity-60">
        {ar ? "إنهاء" : "End"}
      </button>
    </div>
  );
}
