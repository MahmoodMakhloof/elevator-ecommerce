"use client";

/** One tap signs in: WhatsApp's link preview and prefetching never spend the link. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AuthShell, useLeaveAuth } from "@/components/auth/AuthShell";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCartStore } from "@/lib/store/cart.store";

const COPY = {
  ar: { title: "الدخول إلى حسابك", body: "اضغط الزر لتدخل حسابك على مونترا وتجد كل طلباتك.", go: "ادخل حسابي", bad: "الرابط انتهى أو استُخدم من قبل. اطلب رابطًا جديدًا من محادثة واتساب، أو ادخل برقمك.", phone: "الدخول برقم الموبايل" },
  en: { title: "Sign in to your account", body: "Tap the button to open your Montra account with all your requests.", go: "Open my account", bad: "This link has expired or was already used. Ask for a new one on WhatsApp, or sign in with your number.", phone: "Sign in with my number" },
};

export function EnterPage() {
  const router = useRouter();
  const leave = useLeaveAuth("/");
  const { locale } = useI18n();
  const c = COPY[locale === "en" ? "en" : "ar"];
  const token = useRef("");
  const [state, setState] = useState<"ready" | "busy" | "bad">("ready");

  useEffect(() => {
    if (token.current) return;
    token.current = window.location.hash.slice(1);
    // Out of the address bar and the history entry.
    if (token.current) window.history.replaceState(null, "", "/enter");
  }, []);

  const enter = async () => {
    setState("busy");
    try {
      const before = useAuthStore.getState().user?.id;
      const { user, path } = await apiClient.consumeLoginLink(token.current);
      if (before && before !== user.id) useCartStore.getState().clearCart();
      await useAuthStore.getState().fetchUser();
      router.replace(safeRedirectPath(path, window.location.origin) ?? "/profile");
    } catch {
      setState("bad");
    }
  };

  return (
    <AuthShell onBack={leave}>
      <h1 className="m-0 text-[28px] font-bold leading-[1.4]">{c.title}</h1>
      <p role={state === "bad" ? "alert" : undefined} className="mt-3 text-base leading-[1.7] text-muted-foreground">
        {state === "bad" ? c.bad : c.body}
      </p>
      <div className="mt-8">
        {state === "bad" ? (
          <Link href="/login" className="focus-ring press flex h-14 w-full items-center justify-center rounded-md bg-action text-base font-semibold text-action-foreground">
            {c.phone}
          </Link>
        ) : (
          <button type="button" onClick={enter} disabled={state === "busy"} className="focus-ring press flex h-14 w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground disabled:opacity-60">
            {state === "busy" ? <Loader2 aria-hidden className="size-5 animate-spin" /> : null}
            {c.go}
          </button>
        )}
      </div>
    </AuthShell>
  );
}
