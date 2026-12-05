"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  Unlink,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  apiClient,
  type TraderWhatsAppLinkCode,
  type TraderWhatsAppStatus,
} from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";

/** How often we ask the API whether the trader's message has arrived. */
const POLL_MS = 4000;

/**
 * "+20 101 234 5678" for Egyptian mobiles, "+<digits>" for anything else.
 * The API returns the bare international number (no "+", no spaces).
 */
export function formatWhatsAppPhone(raw: string | null | undefined): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("20")) {
    return `+20 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
  }
  return `+${digits}`;
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function errorMessage(error: unknown, fallback: string): string {
  const msg = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join("، ");
  return typeof msg === "string" && msg ? msg : fallback;
}

export function WhatsAppNotificationsCard() {
  const { t, locale } = useI18n();
  const w = t.settings.whatsapp;

  const [status, setStatus] = useState<TraderWhatsAppStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [linkCode, setLinkCode] = useState<TraderWhatsAppLinkCode | null>(null);
  const [requestingCode, setRequestingCode] = useState(false);
  const [togglingNotify, setTogglingNotify] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Keep the latest copy strings reachable from the polling interval
  // without restarting it whenever the locale changes.
  const linkedToastRef = useRef(w.linkedSuccess);
  linkedToastRef.current = w.linkedSuccess;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      setStatus(await apiClient.getWhatsAppStatus());
    } catch (error) {
      console.error("Error loading WhatsApp status:", error);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const expiresAtMs = linkCode ? new Date(linkCode.expiresAt).getTime() : 0;
  const remainingMs = linkCode ? expiresAtMs - now : 0;
  const codeExpired = !!linkCode && remainingMs <= 0;

  // Countdown tick, only while a code is on screen.
  useEffect(() => {
    if (!linkCode) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [linkCode]);

  // Poll until the trader's message links the chat; stop once the code expires.
  useEffect(() => {
    if (!linkCode || codeExpired) return;
    let cancelled = false;
    const id = setInterval(async () => {
      try {
        const next = await apiClient.getWhatsAppStatus();
        if (cancelled) return;
        if (next.linked) {
          setStatus(next);
          setLinkCode(null);
          toast.success(linkedToastRef.current);
        } else if (!next.available) {
          // The channel went down while we were waiting — show that state.
          setStatus(next);
          setLinkCode(null);
        }
      } catch {
        // Transient network error: keep polling until the code expires.
      }
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [linkCode, codeExpired]);

  const requestCode = async () => {
    setRequestingCode(true);
    try {
      setLinkCode(await apiClient.createWhatsAppLinkCode());
    } catch (error) {
      toast.error(errorMessage(error, w.actionError));
    } finally {
      setRequestingCode(false);
    }
  };

  const copyCode = async () => {
    if (!linkCode) return;
    try {
      await navigator.clipboard.writeText(linkCode.code);
      toast.success(w.copied);
    } catch {
      toast.error(w.copyFailed);
    }
  };

  const toggleNotify = async () => {
    if (!status) return;
    const next = !status.notify;
    setTogglingNotify(true);
    try {
      setStatus(await apiClient.setWhatsAppNotify(next));
      toast.success(next ? w.notifyEnabled : w.notifyDisabled);
    } catch (error) {
      toast.error(errorMessage(error, w.actionError));
    } finally {
      setTogglingNotify(false);
    }
  };

  const unlink = async () => {
    setUnlinking(true);
    try {
      await apiClient.unlinkWhatsApp();
      toast.success(w.unlinked);
      setConfirmUnlink(false);
      await load();
    } catch (error) {
      toast.error(errorMessage(error, w.actionError));
    } finally {
      setUnlinking(false);
    }
  };

  const linkedDate = status?.linkedAt
    ? new Date(status.linkedAt).toLocaleDateString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  const header = (
    <CardHeader>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <MessageCircle className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <CardTitle>{w.title}</CardTitle>
          <CardDescription className="mt-1">{w.description}</CardDescription>
        </div>
        {status?.linked && (
          <Badge variant={status.notify ? "default" : "secondary"}>
            {status.notify ? w.notifyOn : w.notifyOff}
          </Badge>
        )}
      </div>
    </CardHeader>
  );

  let body: React.ReactNode;

  if (loading) {
    body = (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  } else if (loadFailed || !status) {
    body = (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center">
        <AlertCircle className="h-5 w-5 shrink-0 text-destructive" />
        <p className="flex-1 text-sm">{w.loadError}</p>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="h-4 w-4" />
          {w.retry}
        </Button>
      </div>
    );
  } else if (status.linked) {
    body = (
      <div className="space-y-5">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border bg-muted/40 p-4">
            <dt className="text-xs text-muted-foreground">{w.linkedTo}</dt>
            <dd className="mt-1 text-lg font-semibold">
              <span dir="ltr" className="font-mono tabular-nums">
                {formatWhatsAppPhone(status.phone)}
              </span>
            </dd>
          </div>
          {linkedDate && (
            <div className="rounded-lg border bg-muted/40 p-4">
              <dt className="text-xs text-muted-foreground">{w.linkedSince}</dt>
              <dd className="mt-1 text-lg font-semibold">{linkedDate}</dd>
            </div>
          )}
        </dl>

        <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
          <label htmlFor="whatsapp-notify" className="text-sm font-medium">
            {w.notifyLabel}
          </label>
          <button
            id="whatsapp-notify"
            type="button"
            role="switch"
            aria-checked={status.notify}
            disabled={togglingNotify || (!status.available && !status.notify)}
            onClick={toggleNotify}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 ${
              status.notify ? "bg-primary" : "bg-input"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-background shadow transition-[margin] ${
                status.notify ? "ms-[22px]" : "ms-0.5"
              }`}
            />
          </button>
        </div>

        {!status.available && (
          <p className="text-sm text-muted-foreground">{w.unavailableBody}</p>
        )}

        <p className="text-sm text-muted-foreground">{w.stopHint}</p>

        <Button variant="outline" onClick={() => setConfirmUnlink(true)} className="text-destructive">
          <Unlink className="h-4 w-4" />
          {w.unlink}
        </Button>
      </div>
    );
  } else if (!status.available) {
    body = (
      <div className="flex gap-3 rounded-lg border bg-muted/40 p-4">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
        <div className="space-y-1">
          <p className="font-medium">{w.unavailableTitle}</p>
          <p className="text-sm text-muted-foreground">{w.unavailableBody}</p>
        </div>
      </div>
    );
  } else if (linkCode) {
    body = (
      <div className="space-y-5">
        <div className="rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 p-5 text-center">
          <p className="text-xs text-muted-foreground">{w.codeLabel}</p>
          <p
            dir="ltr"
            className={`mt-2 select-all break-all font-mono text-2xl font-bold tracking-widest sm:text-3xl ${
              codeExpired ? "text-muted-foreground line-through" : ""
            }`}
          >
            {linkCode.code}
          </p>
          <p className="mt-3 text-sm" aria-live="polite">
            {codeExpired ? (
              <span className="text-destructive">{w.expired}</span>
            ) : (
              <span className="text-muted-foreground">
                {w.expiresIn}{" "}
                <span dir="ltr" className="font-mono font-semibold tabular-nums text-foreground">
                  {formatCountdown(remainingMs)}
                </span>
              </span>
            )}
          </p>
        </div>

        {codeExpired ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button onClick={requestCode} disabled={requestingCode}>
              {requestingCode ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {w.regenerate}
            </Button>
            <Button variant="ghost" onClick={() => setLinkCode(null)}>
              {w.cancel}
            </Button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild size="lg" className="sm:flex-1">
                <a href={linkCode.waLink} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  {w.openWhatsApp}
                </a>
              </Button>
              <Button variant="outline" size="lg" onClick={copyCode}>
                <Copy className="h-4 w-4" />
                {w.copyCode}
              </Button>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium">{w.stepsTitle}</p>
              <ol className="list-decimal space-y-1.5 ps-5 text-sm text-muted-foreground">
                <li>{w.step1}</li>
                <li>{w.step2}</li>
                <li>{w.step3}</li>
              </ol>
              {status.montraNumber && (
                <p className="mt-3 text-xs text-muted-foreground">
                  {w.sendTo}{" "}
                  <span dir="ltr" className="font-mono tabular-nums">
                    {formatWhatsAppPhone(status.montraNumber)}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {w.waiting}
              </span>
              <Button variant="ghost" size="sm" onClick={() => setLinkCode(null)}>
                {w.cancel}
              </Button>
            </div>
          </>
        )}
      </div>
    );
  } else {
    body = (
      <div className="space-y-4">
        <p className="flex gap-2 text-sm text-muted-foreground">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          {w.stopHint}
        </p>
        <Button onClick={requestCode} disabled={requestingCode} className="w-full sm:w-auto">
          {requestingCode ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {w.linking}
            </>
          ) : (
            <>
              <MessageCircle className="h-4 w-4" />
              {w.link}
            </>
          )}
        </Button>
      </div>
    );
  }

  return (
    <>
      <Card className="border-2 shadow-lg">
        {header}
        <CardContent>{body}</CardContent>
      </Card>

      <AlertDialog open={confirmUnlink} onOpenChange={(open) => !unlinking && setConfirmUnlink(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{w.unlinkTitle}</AlertDialogTitle>
            <AlertDialogDescription>{w.unlinkBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={unlinking}>{w.cancel}</AlertDialogCancel>
            <AlertDialogAction
              disabled={unlinking}
              onClick={(e) => {
                e.preventDefault();
                unlink();
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {unlinking && <Loader2 className="h-4 w-4 animate-spin" />}
              {w.unlinkConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
