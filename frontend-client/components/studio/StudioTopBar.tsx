"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Ellipsis,
  FolderOpen,
  Languages,
  Loader2,
  Moon,
  Pencil,
  Redo2,
  RotateCw,
  Save,
  Share2,
  Sun,
  Undo2,
} from "lucide-react";
import { MontraMark } from "@/components/brand/MontraLogo";
import { StudioWordmark } from "@/components/studio/StudioWordmark";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useTheme } from "@/lib/theme";
import type { ElevatorType } from "@/lib/cabin/types";
import { QUOTE_FAILED, QUOTE_THROTTLED, useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { designHash } from "@/lib/cabin/saved-designs";
import { useStudioUiStore, type StudioMode } from "@/lib/store/studioUi.store";
import { useInMontraApp } from "@/lib/studio/app-bridge";
import { cn, formatCurrency } from "@/lib/utils";
import { ELEVATOR_TYPES } from "./tools";
import { ExportMenu, ExportSubMenu, type ExportKind } from "./ExportMenu";
import { Tip } from "./Tip";
import { useEngineering } from "./useEngineering";
import { useStudioAppOrder } from "./useStudioActions";

export interface StudioTopBarProps {
  readOnly?: boolean;
  /** Wired by the save/share/export tasks; no-ops until then. */
  onSave?: () => void;
  /** A save is in flight. */
  saving?: boolean;
  onShare?: () => void;
  /** A share link is being made (the design may be saving first). */
  sharing?: boolean;
  /** Runs one export (the menu lists PDF, DXF, SVG and PNG). */
  onExport?: (kind: ExportKind) => void;
  /** The export being prepared, if any. */
  exportBusy?: ExportKind | null;
  /** Read-only (shared view): open the shared design as the visitor's own copy. */
  onOpenCopy?: () => void;
}

const noop = () => {};

/** A money amount: numbers always read left-to-right. */
function Amount({ value, currency, locale }: { value: number; currency: string; locale: "ar" | "en" }) {
  return (
    <span dir="ltr" className="tabular-nums">
      {formatCurrency(value, locale, currency)}
    </span>
  );
}

function Divider({ className }: { className?: string }) {
  return <span aria-hidden className={cn("h-6 w-px shrink-0 bg-border", className)} />;
}

export function StudioTopBar({
  readOnly = false,
  onSave = noop,
  saving = false,
  onShare = noop,
  sharing = false,
  onExport = noop,
  exportBusy = null,
  onOpenCopy = noop,
}: StudioTopBarProps) {
  const t = useStudioText();
  const { locale, setLocale } = useI18n();
  const { isDark, toggle: toggleTheme } = useTheme();
  const router = useRouter();
  const toggleLocale = () => setLocale(locale === "ar" ? "en" : "ar");

  const elevatorType = useCabinDesignStore((s) => s.elevatorType);
  const setElevatorType = useCabinDesignStore((s) => s.setElevatorType);
  const designName = useCabinDesignStore((s) => s.designName);
  const setDesignName = useCabinDesignStore((s) => s.setDesignName);
  const undo = useCabinDesignStore((s) => s.undo);
  const redo = useCabinDesignStore((s) => s.redo);
  const canUndo = useCabinDesignStore((s) => s.past.length > 0);
  const canRedo = useCabinDesignStore((s) => s.future.length > 0);
  // Saved = what Save would send now matches what was last saved (a string, so re-renders only on a flip).
  const saved = useCabinDesignStore(
    (s) => s.savedHash !== null && s.savedHash === designHash(s.buildInput(), s.designName),
  );
  const quote = useCabinDesignStore((s) => s.quote);
  const quoteLoading = useCabinDesignStore((s) => s.quoteLoading);
  const quoteErrorRaw = useCabinDesignStore((s) => s.quoteError);
  // A rate-limited quote shows localized "retrying shortly" text, never the raw 429 message.
  const quoteError =
    quoteErrorRaw === QUOTE_THROTTLED
      ? t("price.throttled")
      : quoteErrorRaw === QUOTE_FAILED
        ? t("price.failed")
        : quoteErrorRaw;
  // No usable answer (offline, stalled, 5xx, timed out): the customer can ask again.
  const quoteRetry = quoteErrorRaw === QUOTE_FAILED;
  const refreshQuote = useCabinDesignStore((s) => s.refreshQuote);

  const mode = useStudioUiStore((s) => s.mode);
  const setMode = useStudioUiStore((s) => s.setMode);
  const pro = mode === "pro";

  const { worst } = useEngineering();
  const blocked = worst === "error";

  // Inside the Montra app the order is confirmed natively (save, then `order-request`).
  const appOrder = useStudioAppOrder();
  const inApp = useInMontraApp();
  const goOrder = () => {
    if (blocked) return;
    if (appOrder) appOrder();
    else router.push("/design-cabin/review");
  };
  // The shell mounts client-side only (see StudioShell), so reading the platform here is hydration-safe.
  const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

  const typeDef = ELEVATOR_TYPES.find((x) => x.id === elevatorType) ?? ELEVATOR_TYPES[0];
  const TypeIcon = typeDef.icon;

  /* ---------------------------------------------------------------- pieces */

  const typeSelect = (
    <Select value={elevatorType} onValueChange={(v) => setElevatorType(v as ElevatorType)} disabled={readOnly}>
      <SelectTrigger
        aria-label={t("studio.type")}
        className="h-9 w-auto justify-start gap-2 rounded-md border-border bg-transparent px-2.5 font-medium shadow-none hover:bg-muted lg:px-3"
      >
        <TypeIcon className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="max-lg:sr-only">
          <SelectValue>{t(typeDef.label)}</SelectValue>
        </span>
      </SelectTrigger>
      <SelectContent align="start">
        {ELEVATOR_TYPES.map(({ id, icon: Icon, label }) => (
          <SelectItem key={id} value={id}>
            <span className="flex items-center gap-2">
              <Icon className="size-4 text-muted-foreground" aria-hidden />
              {t(label)}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const modes: StudioMode[] = ["simple", "pro"];
  const modeSwitch = (
    <div role="radiogroup" aria-label={t("studio.mode")} className="flex h-9 shrink-0 items-center rounded-md bg-muted p-0.5">
      {modes.map((m) => {
        const on = mode === m;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setMode(m)}
            className={cn(
              "h-8 rounded-[calc(var(--radius)-2px)] px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              // Phones: the touch area reaches 44px tall.
              "max-lg:relative max-lg:after:absolute max-lg:after:-inset-y-1.5 max-lg:after:inset-x-0",
              on ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(m === "simple" ? "mode.simple" : "mode.pro")}
          </button>
        );
      })}
    </div>
  );

  const history = (
    <div className="flex items-center gap-0.5">
      <Tip label={`${t("action.undo")} · ${mod} Z`}>
        <Button variant="ghost" size="icon" className="size-9" aria-label={t("action.undo")} disabled={!canUndo} onClick={undo}>
          <Undo2 className="rtl:-scale-x-100" />
        </Button>
      </Tip>
      <Tip label={`${t("action.redo")} · ${mod} ⇧ Z`}>
        <Button variant="ghost" size="icon" className="size-9" aria-label={t("action.redo")} disabled={!canRedo} onClick={redo}>
          <Redo2 className="rtl:-scale-x-100" />
        </Button>
      </Tip>
    </div>
  );

  const name =
    pro && !readOnly ? (
      <label className="group/name flex min-w-0 max-w-72 flex-1 items-center gap-1.5 rounded-md px-2 ring-1 ring-transparent transition-shadow hover:ring-border focus-within:bg-card focus-within:ring-electric/60">
        <span className="sr-only">{t("design.name")}</span>
        <input
          value={designName}
          onChange={(e) => setDesignName(e.target.value)}
          placeholder={t("design.untitled")}
          maxLength={120}
          className="h-9 min-w-0 flex-1 border-0 bg-transparent p-0 text-sm font-medium text-foreground shadow-none outline-none ring-0 placeholder:text-muted-foreground focus:ring-0"
        />
        <Pencil className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/name:opacity-100" aria-hidden />
      </label>
    ) : (
      <span className={cn("min-w-0 truncate px-2 text-sm font-medium", !designName && "text-muted-foreground")}>
        {designName || t("design.untitled")}
      </span>
    );

  // Phones keep the row for what is there: no amount and nothing in flight → no chip (no «⚠ —» placeholder).
  // A price that could not be fetched is something to say (with Retry), so it stays.
  const priceEmpty = !quote && !quoteLoading && !quoteRetry;
  const price = (
    <div
      className={cn(
        "flex h-9 shrink-0 items-center gap-2 rounded-full border border-border bg-surface ps-3 pe-3.5",
        priceEmpty && "max-lg:hidden",
      )}
      aria-live="polite"
    >
      <span className="text-xs font-medium text-muted-foreground max-sm:sr-only">{t("price.label")}</span>
      {quoteError && !quoteLoading && quoteRetry ? (
        // Nothing came back: say so in words and offer Retry (never an endless spinner).
        // Compact in the bar (⚠ + Retry); the sentence is spoken, shown on wide screens and in the tooltip.
        <span className="flex items-center gap-1" data-testid="studio-price-failed">
          <Tip label={quoteError} align="end">
            <span tabIndex={0} className="flex items-center gap-1 outline-none">
              <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />
              <span className="whitespace-nowrap text-sm font-medium text-foreground max-2xl:sr-only">{quoteError}</span>
            </span>
          </Tip>
          <Button
            variant="ghost"
            size="sm"
            className="-me-2 h-8 gap-1 px-2 text-sm font-semibold text-electric"
            onClick={() => void refreshQuote()}
          >
            <RotateCw className="size-3.5" aria-hidden />
            {t("price.retry")}
          </Button>
        </span>
      ) : quoteError && !quoteLoading ? (
        // The server's message names what to change; the generic text is the fallback.
        <Tip label={quoteError || t("price.error")} align="end">
          <span tabIndex={0} className="flex items-center gap-1.5 text-sm font-semibold text-warning outline-none">
            <AlertTriangle className="size-4" aria-hidden />
            <span className="sr-only">{quoteError || t("price.error")}</span>
            {quote ? <Amount value={quote.total} currency={quote.currency} locale={locale} /> : "—"}
          </span>
        </Tip>
      ) : quote ? (
        <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          {quoteLoading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label={t("price.loading")} />}
          <Amount value={quote.total} currency={quote.currency} locale={locale} />
        </span>
      ) : quoteLoading ? (
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          {t("price.pending")}
        </span>
      ) : (
        // No quote and nothing in flight (catalog failed, design not quotable yet).
        <span className="text-sm font-semibold text-muted-foreground">—</span>
      )}
    </div>
  );

  // The site's own preferences: same locale and theme stores as the header.
  const themeLabel = t(isDark ? "pref.light" : "pref.dark");
  const ThemeIcon = isDark ? Sun : Moon;
  const prefs = (
    <div className={cn("items-center gap-0.5", readOnly ? "flex" : "hidden lg:flex")}>
      <Tip label={t("pref.language")}>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground hover:text-foreground"
          aria-label={t("pref.language")}
          onClick={toggleLocale}
        >
          <span className={cn("font-semibold leading-none", locale === "ar" ? "text-[13px]" : "text-base")}>
            {t("pref.languageShort")}
          </span>
        </Button>
      </Tip>
      <Tip label={themeLabel}>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground hover:text-foreground"
          aria-label={themeLabel}
          onClick={toggleTheme}
        >
          <ThemeIcon />
        </Button>
      </Tip>
    </div>
  );

  const orderButton = (
    <Button
      variant="electric"
      size="sm"
      // aria-disabled rather than disabled: the button stays focusable, so the
      // reason in the tooltip is reachable by keyboard.
      aria-disabled={blocked || undefined}
      aria-describedby={blocked ? "studio-order-reason" : undefined}
      className={cn(blocked && "cursor-not-allowed opacity-50 shadow-none hover:bg-electric active:translate-y-0")}
      onClick={goOrder}
    >
      {t("action.order")}
      <ArrowRight className="rtl:rotate-180" />
    </Button>
  );
  const order = blocked ? (
    <Tip label={t("order.blocked")} align="end" id="studio-order-reason">
      {orderButton}
    </Tip>
  ) : (
    orderButton
  );

  const saveLabel = t(saving ? "action.saving" : saved ? "action.saved" : "action.save");
  const saveButton = (
    <Button
      variant="ghost"
      size="sm"
      onClick={onSave}
      disabled={saving}
      aria-label={saveLabel}
      className={cn(saved && "text-success hover:text-success")}
    >
      {saving ? <Loader2 className="animate-spin" /> : saved ? <Check /> : <Save />}
      <span className="max-xl:hidden">{saveLabel}</span>
    </Button>
  );

  /* ---------------------------------------------------------------- layout */

  return (
    <header
      className={cn(
        "flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-3 lg:gap-3 lg:px-4",
        // Phones: one slim row (48px) under the notch. Inside the Montra app the native
        // header already sits under the status bar: the WebView starts below it, so no
        // safe-area padding here (Android WebViews in edge-to-edge apps still report the
        // status-bar inset, which left an empty band between the two headers).
        inApp
          ? "max-lg:h-12 max-lg:px-2"
          : "max-lg:h-[calc(3rem+env(safe-area-inset-top))] max-lg:px-2 max-lg:pt-[env(safe-area-inset-top)]",
      )}
    >
      {/* In the Montra app the mark is not a way out: the app's own header has the close button
          and already names the studio, so on phones the mark is dropped altogether. */}
      {inApp ? (
        <span dir="ltr" className="flex shrink-0 items-center gap-2 max-lg:hidden">
          <MontraMark className="h-6" />
          <StudioWordmark className="hidden h-[15px] text-foreground lg:inline-block" />
          <span className="sr-only">{t("studio.brand")}</span>
        </span>
      ) : (
        <Link
          href="/"
          aria-label={t("studio.home")}
          dir="ltr"
          className="flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring max-lg:size-11 max-lg:justify-center"
        >
          <MontraMark className="h-6" />
          <StudioWordmark className="hidden h-[15px] text-foreground lg:inline-block" />
          <span className="sr-only">{t("studio.brand")}</span>
        </Link>
      )}

      <Divider className="max-lg:hidden" />
      {/* Phones: the type moves into the «…» menu (a shared view shows none). */}
      <div className="max-lg:hidden">{typeSelect}</div>
      {!readOnly && modeSwitch}

      {!readOnly && (
        <>
          <Divider className="max-lg:hidden" />
          <div className="hidden lg:block">{history}</div>
        </>
      )}

      <div className="hidden min-w-0 flex-1 items-center lg:flex">{name}</div>
      <div className="flex-1 lg:hidden" />

      {!readOnly && (
        <div className="hidden items-center gap-1 lg:flex">
          {saveButton}
          <Button variant="ghost" size="sm" onClick={onShare} disabled={sharing} aria-label={t("action.share")}>
            {sharing ? <Loader2 className="animate-spin" /> : <Share2 />}
            <span className="max-xl:hidden">{t("action.share")}</span>
          </Button>
          <ExportMenu onExport={onExport} busy={exportBusy} />
          <Divider className="mx-1" />
          <Tip label={t("action.myDesigns")}>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/studio/designs" aria-label={t("action.myDesigns")}>
                <FolderOpen />
                <span className="max-2xl:hidden">{t("action.myDesigns")}</span>
              </Link>
            </Button>
          </Tip>
        </div>
      )}

      {readOnly && (
        <div className="flex items-center gap-1">
          <ExportMenu onExport={onExport} busy={exportBusy} compact />
        </div>
      )}
      {prefs}
      {/* A shared design is shown without a price: the payload has none. */}
      {!readOnly && price}
      {!readOnly && <div className="hidden lg:block">{order}</div>}
      {readOnly && (
        <Button variant="electric" size="sm" onClick={onOpenCopy}>
          <Copy className="max-sm:hidden" />
          <span className="sm:hidden">{t("shared.openCopyShort")}</span>
          <span className="max-sm:hidden">{t("shared.openCopy")}</span>
        </Button>
      )}

      {!readOnly && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-11 lg:hidden" aria-label={t("action.more")}>
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            // Touch rows (44px) and a scroll when the phone is short.
            className="max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-56 overflow-y-auto [&_[role^=menuitem]]:min-h-11"
          >
            <DropdownMenuItem disabled={blocked} onSelect={goOrder} className="font-semibold text-electric">
              <ArrowRight className="me-2 size-4 rtl:rotate-180" />
              {t("action.order")}
            </DropdownMenuItem>
            {blocked && <p className="px-3 pb-2 text-xs text-muted-foreground">{t("order.blocked")}</p>}
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={!canUndo} onSelect={undo}>
              <Undo2 className="me-2 size-4 rtl:-scale-x-100" />
              {t("action.undo")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!canRedo} onSelect={redo}>
              <Redo2 className="me-2 size-4 rtl:-scale-x-100" />
              {t("action.redo")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onSave} disabled={saving}>
              {saved ? <Check className="me-2 size-4 text-success" /> : <Save className="me-2 size-4" />}
              {t(saving ? "action.saving" : saved ? "action.saved" : "action.save")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onShare} disabled={sharing}>
              {sharing ? <Loader2 className="me-2 size-4 animate-spin" /> : <Share2 className="me-2 size-4" />}
              {t("action.share")}
            </DropdownMenuItem>
            <ExportSubMenu onExport={onExport} busy={exportBusy} />
            <DropdownMenuItem asChild>
              <Link href="/studio/designs">
                <FolderOpen className="me-2 size-4" />
                {t("action.myDesigns")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground">{t("studio.type")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={elevatorType} onValueChange={(v) => setElevatorType(v as ElevatorType)}>
              {ELEVATOR_TYPES.map(({ id, icon: Icon, label }) => (
                <DropdownMenuRadioItem key={id} value={id}>
                  <Icon className="me-2 size-4 text-muted-foreground" aria-hidden />
                  {t(label)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={toggleLocale} aria-label={t("pref.language")}>
              <Languages className="me-2 size-4" />
              {t("pref.languageName")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={toggleTheme}>
              <ThemeIcon className="me-2 size-4" />
              {themeLabel}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </header>
  );
}
