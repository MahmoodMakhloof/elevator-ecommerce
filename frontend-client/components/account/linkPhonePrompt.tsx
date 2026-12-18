"use client";

/**
 * After an email sign-in: a dismissible prompt to link a phone (the customer app
 * signs in by phone only). Shown once per browser until linked or dismissed
 * («لا تذكّرني»); «اربط الآن» opens the card at /profile#link-phone.
 */
import Link from "next/link";
import { toast } from "sonner";
import { Smartphone, X } from "lucide-react";
import type { User } from "@/lib/types";

const DISMISSED_KEY = "montra-link-phone-dismissed";

export function promptLinkPhone(user: User | null | undefined, isAr: boolean): void {
  if (!user || user.loginPhone) return;
  try {
    if (localStorage.getItem(DISMISSED_KEY) === "1") return;
  } catch {
    /* storage unavailable: still show it once */
  }
  const dismiss = (id: string | number) => {
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* ignore */
    }
    toast.dismiss(id);
  };
  toast.custom(
    (tt) => (
      <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-4 text-foreground shadow-3" data-testid="link-phone-prompt">
        <Smartphone aria-hidden className="mt-0.5 size-5 shrink-0 text-action" />
        <div className="flex flex-col gap-2 text-sm">
          <p className="m-0 font-semibold">
            {isAr ? "اربط رقم هاتفك لتسجيل الدخول من التطبيق" : "Link your phone to sign in to the app"}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/profile#link-phone"
              onClick={() => toast.dismiss(tt)}
              className="inline-flex min-h-11 items-center font-semibold text-action hover:underline"
            >
              {isAr ? "اربط الآن" : "Link now"}
            </Link>
            <button
              type="button"
              onClick={() => dismiss(tt)}
              className="inline-flex min-h-11 items-center text-muted-foreground hover:underline"
            >
              {isAr ? "لا تذكّرني" : "Don't remind me"}
            </button>
          </div>
        </div>
        <button
          type="button"
          aria-label={isAr ? "إغلاق" : "Close"}
          onClick={() => toast.dismiss(tt)}
          className="-m-2 inline-flex size-11 shrink-0 items-center justify-center text-muted-foreground"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
    ),
    { duration: 8_000, id: "link-phone-prompt" },
  );
}
