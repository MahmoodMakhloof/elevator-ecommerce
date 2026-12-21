"use client";

/** Opens the storefront (or the trader portal) in a new tab, working as this account (docs/ACT_AS.md). */
import { useState } from "react";
import { UserCog } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { apiClient, type ActAsStarted } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";

export type ActAsInput = Parameters<typeof apiClient.actAsStart>[0];

/** Call from a click: the tab must open before the request, or the browser blocks it. */
export async function openActAs(input: ActAsInput): Promise<ActAsStarted | null> {
  const tab = window.open("", "_blank");
  try {
    const started = await apiClient.actAsStart(input);
    if (tab) {
      tab.opener = null;
      tab.location.href = started.url;
    } else {
      window.location.assign(started.url);
    }
    toast.success(started.account.created ? "اتفتح حساب جديد بالرقم ده" : `بتشتغل باسم ${started.account.companyName ?? started.account.name}`);
    return started;
  } catch (e) {
    tab?.close();
    toast.error(apiErrorText(e));
    return null;
  }
}

export function ActAsButton({ input, label = "ادخل باسمه", variant = "outline", size = "sm" }: { input: ActAsInput; label?: string; variant?: "outline" | "default"; size?: "sm" | "default" }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await openActAs(input);
        setBusy(false);
      }}
    >
      <UserCog className="size-4" />
      {label}
    </Button>
  );
}
