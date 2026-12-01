"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Boxes, Copy, Factory, FolderOpen, Link2, Loader2, Plus, Share2, Trash2 } from "lucide-react";
import { CabinDrawing } from "@/components/cabin/CabinDrawing";
import { PageContainer } from "@/components/layout/PageContainer";
import { ShareDialog } from "@/components/studio/ShareDialog";
import { Tip } from "@/components/studio/Tip";
import { ELEVATOR_TYPES, fill } from "@/components/studio/tools";
import { currentDesignHash, type SharedLink } from "@/components/studio/useStudioActions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { apiClient } from "@/lib/api/client";
import { planSheet } from "@/lib/cabin/drawings";
import { COP_WIDTH_MM } from "@/lib/cabin/geometry";
import { designToInput, errorStatus, hasUnsavedWork, relativeTime, shareUrl } from "@/lib/cabin/saved-designs";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import type { CabinDesign } from "@/lib/cabin/types";
import { useI18n } from "@/lib/i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";

/** The plan outline and doors: enough to recognise a cabin at card size. */
function PlanThumb({ design }: { design: CabinDesign }) {
  const sheet = useMemo(() => {
    const full = planSheet({
      elevatorType: design.elevatorType ?? "PASSENGER",
      dimensions: { widthMm: design.widthMm, depthMm: design.depthMm, heightMm: design.heightMm },
      doors: (design.doorPlacements ?? []).map((d, i) => ({ ...d, id: `${design.id}-door-${i}` })),
      cop: null,
      copWidthMm: COP_WIDTH_MM,
    });
    return { ...full, prims: full.prims.filter((p) => p.layer === "CABIN" || p.layer === "DOORS") };
  }, [design]);
  return (
    <div className="flex h-40 items-center justify-center border-b border-border bg-surface p-5" aria-hidden>
      <CabinDrawing sheet={sheet} className="pointer-events-none h-full max-w-full text-foreground" />
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-80 rounded-lg" />
      ))}
    </div>
  );
}

export default function DesignsClient() {
  const t = useStudioText();
  const { locale } = useI18n();
  const router = useRouter();
  const { ready } = useRequireAuth();

  const [designs, setDesigns] = useState<CabinDesign[]>([]);
  const [loading, setLoading] = useState(true);
  /** Why the list could not load: a non-customer account (403) or anything else. */
  const [error, setError] = useState<false | "forbidden" | "failed">(false);
  /** Id of the design an action is running on (open / duplicate / delete). */
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<CabinDesign | null>(null);
  /** An Open / New design waiting on "discard unsaved changes?". */
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [shareLink, setShareLink] = useState<SharedLink | null>(null);
  /** Id of the design whose link is being made (its Share button spins, not Open). */
  const [sharingId, setSharingId] = useState<string | null>(null);

  /** Runs `action` now, or after the customer agrees to drop the studio's unsaved work. */
  const guarded = (action: () => void) => {
    const s = useCabinDesignStore.getState();
    const unsaved = hasUnsavedWork({
      savedHash: s.savedHash,
      currentHash: currentDesignHash(),
      edited: s.edited,
      designName: s.designName,
    });
    if (unsaved) setPending(() => action);
    else action();
  };

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      setDesigns((await apiClient.listCabinDesigns()) ?? []);
    } catch (err) {
      setError(errorStatus(err) === 403 ? "forbidden" : "failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ready) void load();
  }, [ready]);

  const nameOf = (d: CabinDesign) => d.name?.trim() || t("designs.untitled");

  const newDesign = () => {
    const store = useCabinDesignStore.getState();
    store.reset();
    store.startFromScratch();
    router.push("/studio");
  };

  const open = async (design: CabinDesign) => {
    setBusy(design.id);
    const store = useCabinDesignStore.getState();
    // With the catalog and profiles in hand the design settles right away, so
    // the hash taken below is exactly what the studio will show: "Saved".
    await Promise.all([
      store.catalog ? null : store.loadCatalog(),
      store.profiles ? null : store.loadProfiles(),
    ]);
    if (!useCabinDesignStore.getState().catalog) {
      // Without the catalog the picks can't be placed; keep their current design and stay.
      toast.error(t("designs.openFailed"));
      setBusy(null);
      return;
    }
    store.loadDesign({ ...design, optionIds: (design.selections ?? []).map((s) => s.optionId) });
    // An ordered design keeps its id too: saving it again makes a new draft.
    useCabinDesignStore.getState().markSaved(design.id, currentDesignHash());
    // The start screen must not cover the design they just opened.
    useStudioUiStore.getState().setOnboarded(true);
    router.push("/studio");
  };

  const duplicate = async (design: CabinDesign) => {
    setBusy(design.id);
    try {
      const copy = await apiClient.createCabinDesign(
        designToInput(design, `${nameOf(design)}${t("designs.copySuffix")}`.slice(0, 120)),
      );
      setDesigns((list) => [copy, ...list]);
      toast.success(t("designs.duplicated"));
    } catch {
      toast.error(t("designs.duplicateFailed"));
    } finally {
      setBusy(null);
    }
  };

  const share = async (design: CabinDesign) => {
    setBusy(design.id);
    setSharingId(design.id);
    try {
      const { token } = await apiClient.shareCabinDesign(design.id);
      setDesigns((list) => list.map((d) => (d.id === design.id ? { ...d, shareToken: token } : d)));
      setShareLink({ url: shareUrl(window.location.origin, token), designId: design.id });
    } catch {
      toast.error(t("share.failed"));
    } finally {
      setSharingId(null);
      setBusy(null);
    }
  };

  // «اطلب عروض من مصانع»: a tender draft (category cabin-manufacturing) from
  // the design; the customer reviews and publishes it on the tender page.
  const factoryOffers = async (design: CabinDesign) => {
    setBusy(design.id);
    try {
      const { tenderId } = await apiClient.requestCabinFactoryOffers(design.id);
      router.push(`/tenders/${tenderId}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || (locale === "ar" ? "تعذّر إنشاء المناقصة" : "Could not create the tender"));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (design: CabinDesign) => {
    setBusy(design.id);
    try {
      await apiClient.deleteCabinDesign(design.id);
      setDesigns((list) => list.filter((d) => d.id !== design.id));
      // The studio must not keep saving into a design that no longer exists.
      if (useCabinDesignStore.getState().savedDesignId === design.id) {
        useCabinDesignStore.getState().setSavedDesignId(null);
      }
      setConfirm(null);
      toast.success(t("designs.deleted"));
    } catch {
      toast.error(t("designs.deleteFailed"));
    } finally {
      setBusy(null);
    }
  };

  const header = (
    <PageHeader
      breadcrumb={
        <Badge variant="outline" className="uppercase tracking-wide">
          Montra Studio
        </Badge>
      }
      title={t("designs.title")}
      description={t("designs.description")}
      actions={
        <Button variant="electric" onClick={() => guarded(newDesign)}>
          <Plus className="size-4" />
          {t("designs.new")}
        </Button>
      }
    />
  );

  if (!ready) {
    return (
      <PageContainer>
        <GridSkeleton />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {header}

      {loading ? (
        <GridSkeleton />
      ) : error === "forbidden" ? (
        <ErrorState title={t("designs.customerOnly")} description={t("designs.customerOnlyHint")} />
      ) : error ? (
        <ErrorState title={t("designs.loadFailed")} description={t("designs.loadFailedHint")} onRetry={load} />
      ) : designs.length === 0 ? (
        <EmptyState
          icon={<Boxes />}
          title={t("designs.empty")}
          description={t("designs.emptyHint")}
          action={
            <Button variant="electric" onClick={() => guarded(newDesign)}>
              <Plus className="size-4" />
              {t("designs.new")}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {designs.map((design, idx) => {
            const type = ELEVATOR_TYPES.find((x) => x.id === (design.elevatorType ?? "PASSENGER")) ?? ELEVATOR_TYPES[0];
            const TypeIcon = type.icon;
            const ordered = design.status === "SUBMITTED";
            const working = busy === design.id;
            const name = nameOf(design);
            return (
              <motion.div
                key={design.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: "easeOut", delay: Math.min(idx * 0.04, 0.2) }}
              >
                <Card className="flex h-full flex-col overflow-hidden">
                  <button
                    type="button"
                    onClick={() => guarded(() => void open(design))}
                    disabled={!!busy}
                    className="group block text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    aria-label={`${t("designs.open")}: ${name}`}
                  >
                    <PlanThumb design={design} />
                  </button>

                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className={design.name?.trim() ? "min-w-0 truncate font-semibold" : "min-w-0 truncate font-semibold text-muted-foreground"}>
                        {name}
                      </h2>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {design.shareToken && (
                          <Badge variant="outline" className="gap-1 text-electric">
                            <Link2 className="size-3" aria-hidden />
                            {t("designs.shared")}
                          </Badge>
                        )}
                        <Badge variant={ordered ? "success" : "secondary"}>
                          {t(`designs.status.${design.status}` as StudioKey)}
                        </Badge>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 text-foreground">
                        <TypeIcon className="size-4 text-primary" aria-hidden />
                        {t(type.label)}
                      </span>
                      <span aria-hidden className="h-3.5 w-px bg-border" />
                      <span dir="ltr" className="tabular-nums">
                        {design.widthMm} × {design.depthMm} × {design.heightMm} {t("unit.mm")}
                      </span>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      {fill(t("designs.updated"), { when: relativeTime(design.updatedAt, locale) })}
                    </p>

                    <div className="mt-auto flex items-center gap-2 pt-1">
                      <Button size="sm" variant="default" onClick={() => guarded(() => void open(design))} disabled={!!busy} className="flex-1">
                        {working && sharingId !== design.id ? <Loader2 className="animate-spin" /> : <FolderOpen />}
                        {t("designs.open")}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void duplicate(design)} disabled={!!busy}>
                        <Copy />
                        {t("designs.duplicate")}
                      </Button>
                      {!ordered && (
                        <Tip label={locale === "ar" ? "اطلب عروضاً من مصانع" : "Ask factories for offers"}>
                          <Button
                            size="sm"
                            variant="outline"
                            className="w-9 px-0"
                            aria-label={`${locale === "ar" ? "اطلب عروضاً من مصانع" : "Ask factories for offers"}: ${name}`}
                            disabled={!!busy}
                            onClick={() => void factoryOffers(design)}
                          >
                            <Factory />
                          </Button>
                        </Tip>
                      )}
                      <Tip label={t("designs.share")}>
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-9 px-0"
                          aria-label={`${t("designs.share")}: ${name}`}
                          disabled={!!busy}
                          onClick={() => void share(design)}
                        >
                          {sharingId === design.id ? <Loader2 className="animate-spin" /> : <Share2 />}
                        </Button>
                      </Tip>
                      <Tip label={ordered ? t("designs.orderedHint") : t("designs.delete")} align="end">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="w-9 px-0 text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
                          aria-label={`${t("designs.delete")}: ${name}`}
                          disabled={ordered || !!busy}
                          onClick={() => setConfirm(design)}
                        >
                          <Trash2 />
                        </Button>
                      </Tip>
                    </div>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      <ShareDialog
        link={shareLink}
        onClose={() => setShareLink(null)}
        onStopped={(id) => setDesigns((list) => list.map((d) => (d.id === id ? { ...d, shareToken: null } : d)))}
      />

      <Dialog open={!!pending} onOpenChange={(v) => !v && setPending(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("designs.discardTitle")}</DialogTitle>
            <DialogDescription>{t("designs.discardBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)}>
              {t("designs.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                const run = pending;
                setPending(null);
                run?.();
              }}
            >
              {t("designs.discardConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirm} onOpenChange={(v) => !v && !busy && setConfirm(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("designs.deleteTitle")}</DialogTitle>
            <DialogDescription>
              {fill(t("designs.deleteBody"), { name: confirm ? nameOf(confirm) : "" })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)} disabled={!!busy}>
              {t("designs.cancel")}
            </Button>
            <Button variant="destructive" onClick={() => confirm && void remove(confirm)} disabled={!!busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Trash2 />}
              {t("designs.deleteConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
