"use client";

/**
 * «التطبيقات المرتبطة»: the external systems (Montra ERP) the customer linked
 * to this account with a phone code. The owner sees them and can disconnect
 * any of them at any time (GET/DELETE /account/linked-apps).
 */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Plug } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { useAccountCopy } from "@/lib/i18n/account";
import { apiError } from "@/components/market/shared";
import { AppBar } from "@/components/v2/AppBar";
import { ErrorState, SignInState, StateView } from "@/components/v2/StateView";
import { useAuthStore } from "@/lib/store/auth.store";

type LinkedApp = { id: string; appName: string; externalTenantId: string; linkedAt: string };

export function LinkedAppsClient() {
  const c = useAccountCopy();
  const user = useAuthStore((s) => s.user);
  const [rows, setRows] = useState<LinkedApp[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await apiClient.getLinkedApps());
    } catch (err) {
      setError(apiError(err, c.failed));
    }
  }, [c.failed]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  const revoke = async (id: string) => {
    if (!window.confirm(c.linkedAppsConfirm)) return;
    setBusyId(id);
    try {
      await apiClient.revokeLinkedApp(id);
      toast.success(c.linkedAppsRevoked);
      await load();
    } catch (err) {
      toast.error(apiError(err, c.failed));
    } finally {
      setBusyId(null);
    }
  };

  const fmt = (iso: string) => new Date(iso).toLocaleDateString(c.isAr ? "ar-EG-u-nu-latn" : "en-GB");

  let body;
  if (!user) body = <SignInState redirect="/profile/linked-apps" />;
  else if (error) body = <ErrorState message={error} onRetry={() => void load()} />;
  else if (!rows) body = <Loader2 aria-hidden className="mx-auto mt-10 size-6 animate-spin text-text-muted" />;
  else if (rows.length === 0)
    body = <StateView icon={<Plug strokeWidth={1.75} />} title={c.linkedAppsEmpty} className="rounded-lg bg-card py-10 shadow-1" />;
  else
    body = (
      <ul className="m-0 list-none overflow-hidden rounded-lg bg-card p-0 shadow-1 [&>*+*]:border-t [&>*+*]:border-divider" data-testid="linked-apps-list">
        {rows.map((r) => (
          <li key={r.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-well text-text-muted">
              <Plug className="size-5" strokeWidth={1.75} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium text-foreground">{r.appName}</span>
              <span className="block text-[13px] text-text-muted">{c.linkedAppsSince(fmt(r.linkedAt))}</span>
            </span>
            <button
              type="button"
              disabled={busyId === r.id}
              onClick={() => void revoke(r.id)}
              className="focus-ring press min-h-11 rounded-md px-3 text-[14px] font-semibold text-destructive disabled:opacity-50"
            >
              {c.linkedAppsRevoke}
            </button>
          </li>
        ))}
      </ul>
    );

  return (
    <div className="mx-auto w-full max-w-2xl pb-24">
      <AppBar tone="plain" back={{ href: "/profile", label: c.close }} title={c.linkedApps} />
      <div className="space-y-4 px-4 pt-4">
        <p className="m-0 text-[14px] leading-relaxed text-text-muted">{c.linkedAppsIntro}</p>
        {body}
      </div>
    </div>
  );
}
