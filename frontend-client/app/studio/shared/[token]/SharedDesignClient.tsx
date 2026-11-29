"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Link2Off } from "lucide-react";
import { MontraMark } from "@/components/brand/MontraLogo";
import { StudioShell, StudioSkeleton } from "@/components/studio/StudioShell";
import { useStoresHydrated } from "@/components/studio/useStoresHydrated";
import { currentDesignHash } from "@/components/studio/useStudioActions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { apiClient } from "@/lib/api/client";
import { errorStatus, hasUnsavedWork, sharedCopyName } from "@/lib/cabin/saved-designs";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useInMontraApp } from "@/lib/studio/app-bridge";
import type { SharedCabinDesign } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";

type Phase = "loading" | "ready" | "missing" | "failed";

/** The page around a message: the studio has no site header, so it brings its own mark. */
function Frame({ children }: { children: React.ReactNode }) {
  const t = useStudioText();
  // In the Montra app the mark is not a way out: the app's own header has the close button.
  const inApp = useInMontraApp();
  const mark = (
    <>
      <MontraMark className="h-6" />
      <span className="flex items-baseline gap-1 text-[15px] tracking-tight">
        <span className="font-bold">Montra</span>
        <span className="font-medium text-muted-foreground">{t("studio.name")}</span>
      </span>
    </>
  );
  return (
    <div className="fixed inset-0 flex flex-col bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center border-b border-border bg-card px-3 lg:px-4">
        {inApp ? (
          <span className="flex items-center gap-2">{mark}</span>
        ) : (
          <Link
            href="/"
            aria-label={t("studio.home")}
            className="flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {mark}
          </Link>
        )}
      </header>
      <main className="flex flex-1 items-center justify-center overflow-y-auto p-4">
        <div className="w-full max-w-lg">{children}</div>
      </main>
    </div>
  );
}

/**
 * `/studio/shared/[token]`: someone's cabin, read-only.
 *
 * The shared design is shown through the studio's own store, but as a
 * *preview*: the visitor's own design is stashed and persistence frozen on it
 * (see `beginSharedPreview`), so neither this page, a reload in the middle of
 * it, nor leaving it can replace their work. "Open a copy" is the one way the
 * shared design becomes theirs.
 */
export default function SharedDesignClient({ token }: { token: string }) {
  const t = useStudioText();
  const router = useRouter();
  const hydrated = useStoresHydrated();
  const [phase, setPhase] = useState<Phase>("loading");
  const [attempt, setAttempt] = useState(0);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const shared = useRef<SharedCabinDesign | null>(null);
  /** Whether the studio held unsaved work of the visitor's before the preview began. */
  const visitorUnsaved = useRef(false);

  useEffect(() => {
    // The stash must be the visitor's persisted design, so wait until it is read back.
    if (!hydrated) return;
    let cancelled = false;
    apiClient
      .getSharedCabinDesign(token)
      .then((design) => {
        if (cancelled) return;
        const store = useCabinDesignStore.getState();
        if (!store.sharedPreview) {
          visitorUnsaved.current = hasUnsavedWork({
            savedHash: store.savedHash,
            currentHash: currentDesignHash(),
            edited: store.edited,
            designName: store.designName,
          });
        }
        shared.current = design;
        store.beginSharedPreview(design);
        setPhase("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        setPhase(errorStatus(err) === 404 ? "missing" : "failed");
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, token, attempt]);

  // Leaving the page gives the visitor their own design back.
  useEffect(() => () => useCabinDesignStore.getState().endSharedPreview(), []);

  const openCopy = () => {
    const design = shared.current;
    if (!design) return;
    setConfirmReplace(false);
    useCabinDesignStore
      .getState()
      .adoptSharedPreview(sharedCopyName(design.name, t("designs.untitled"), t("designs.copySuffix")));
    // The start screen must not cover the copy they just opened.
    useStudioUiStore.getState().setOnboarded(true);
    router.push("/studio");
  };

  if (phase === "missing") {
    return (
      <Frame>
        <EmptyState
          icon={<Link2Off />}
          title={t("shared.notFound")}
          description={t("shared.notFoundHint")}
          action={
            <Button variant="electric" asChild>
              <Link href="/studio">
                {t("shared.toStudio")}
                <ArrowRight className="rtl:rotate-180" />
              </Link>
            </Button>
          }
        />
      </Frame>
    );
  }

  if (phase === "failed") {
    return (
      <Frame>
        <ErrorState
          title={t("shared.loadFailed")}
          description={t("shared.loadFailedHint")}
          onRetry={() => {
            setPhase("loading");
            setAttempt((n) => n + 1);
          }}
          retryLabel={t("shared.retry")}
        />
      </Frame>
    );
  }

  if (phase === "loading") return <StudioSkeleton readOnly />;

  return (
    <>
      <StudioShell
        readOnly
        onOpenCopy={() => (visitorUnsaved.current ? setConfirmReplace(true) : openCopy())}
        gateBackTo={`/studio/shared/${encodeURIComponent(token)}`}
      />
      <Dialog open={confirmReplace} onOpenChange={setConfirmReplace}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("shared.replaceTitle")}</DialogTitle>
            <DialogDescription>{t("shared.replaceBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmReplace(false)}>
              {t("designs.cancel")}
            </Button>
            <Button variant="destructive" onClick={openCopy}>
              {t("shared.replaceConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
