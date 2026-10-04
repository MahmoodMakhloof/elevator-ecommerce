"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ButtonLoading } from "@/components/ui/loading";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { arabicErrorMessage } from "@/lib/i18n";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Defaults to "هل أنت متأكد؟". */
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Defaults to "تأكيد". */
  confirmLabel?: React.ReactNode;
  /** Defaults to "إلغاء". */
  cancelLabel?: React.ReactNode;
  /** "destructive" paints the confirm button red. */
  tone?: "default" | "destructive";
  /** Show a reason textarea. */
  withReason?: boolean;
  /** Confirm stays disabled until the reason has content. Implies withReason. */
  reasonRequired?: boolean;
  reasonLabel?: React.ReactNode;
  reasonPlaceholder?: string;
  /** Minimum trimmed length when required. Default 1. */
  reasonMinLength?: number;
  /**
   * Runs the action. If it returns a promise the dialog shows a spinner and
   * closes only on success; a thrown error is shown inside the dialog (via
   * arabicErrorMessage) and the dialog stays open.
   */
  onConfirm: (reason?: string) => void | Promise<void>;
  /** Extra body content (e.g. a summary of what will change). */
  children?: React.ReactNode;
}

/**
 * Replacement for window.confirm / window.prompt.
 * Cancelling, pressing Escape or clicking outside NEVER runs onConfirm.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "default",
  withReason = false,
  reasonRequired = false,
  reasonLabel,
  reasonPlaceholder,
  reasonMinLength = 1,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  const [reason, setReason] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [touched, setTouched] = React.useState(false);
  const showReason = withReason || reasonRequired;
  const reasonId = React.useId();

  React.useEffect(() => {
    if (open) {
      setReason("");
      setError(null);
      setTouched(false);
      setPending(false);
    }
  }, [open]);

  const reasonInvalid = reasonRequired && reason.trim().length < reasonMinLength;

  const handleOpenChange = (next: boolean) => {
    if (pending) return; // don't close mid-request
    onOpenChange(next);
  };

  const handleConfirm = async () => {
    setTouched(true);
    if (reasonInvalid) return;
    setError(null);
    try {
      const result = onConfirm(showReason ? reason.trim() : undefined);
      if (result && typeof (result as Promise<void>).then === "function") {
        setPending(true);
        await result;
      }
      onOpenChange(false);
    } catch (err) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const e = err as any;
      setError(arabicErrorMessage(e?.response?.data?.message ?? e?.message, e?.response?.status) || "تعذّر تنفيذ العملية");
    } finally {
      setPending(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title ?? "هل أنت متأكد؟"}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>

        {children}

        {showReason ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor={reasonId}>
              {reasonLabel ?? "السبب"}
              {!reasonRequired ? (
                <span className="text-xs font-normal text-muted-foreground">({"اختياري"})</span>
              ) : null}
            </Label>
            <Textarea
              id={reasonId}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder={reasonPlaceholder ?? "اكتب السبب…"}
              aria-invalid={touched && reasonInvalid}
              disabled={pending}
              rows={3}
            />
            {touched && reasonInvalid ? (
              <p className="text-xs font-medium text-destructive">{"السبب مطلوب"}</p>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded border border-destructive/30 bg-destructive-soft px-3 py-2.5 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <AlertDialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={pending}>
            {cancelLabel ?? "إلغاء"}
          </Button>
          <Button
            variant={tone === "destructive" ? "destructive" : "default"}
            onClick={handleConfirm}
            disabled={pending || (touched && reasonInvalid)}
          >
            {pending ? <ButtonLoading /> : null}
            {confirmLabel ?? "تأكيد"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export type ConfirmOptions = Omit<ConfirmDialogProps, "open" | "onOpenChange" | "onConfirm" | "children">;

export interface ConfirmResult {
  confirmed: boolean;
  reason?: string;
}

/**
 * Promise-style confirm for quick `window.confirm` replacements:
 *
 *   const { confirm, confirmDialog } = useConfirm();
 *   ...
 *   const { confirmed, reason } = await confirm({
 *     title: "حذف الصنف",
 *     description: "لن تتمكن من التراجع عن هذا الإجراء.",
 *     tone: "destructive",
 *   });
 *   if (!confirmed) return;
 *   ...
 *   return <>{page}{confirmDialog}</>;
 *
 * Resolves `{ confirmed: false }` on cancel/Escape/outside click. The action
 * runs AFTER the dialog closes, so show its own loading/toast. Use
 * <ConfirmDialog onConfirm> directly when you want the spinner and error
 * inside the dialog.
 */
export function useConfirm() {
  const [state, setState] = React.useState<{
    options: ConfirmOptions;
    resolve: (result: ConfirmResult) => void;
  } | null>(null);

  const confirm = React.useCallback(
    (options: ConfirmOptions = {}) =>
      new Promise<ConfirmResult>((resolve) => setState({ options, resolve })),
    [],
  );

  const settledRef = React.useRef(false);
  React.useEffect(() => {
    settledRef.current = false;
  }, [state]);

  const confirmDialog = state ? (
    <ConfirmDialog
      {...state.options}
      open
      onOpenChange={(open) => {
        if (open) return;
        if (!settledRef.current) {
          settledRef.current = true;
          state.resolve({ confirmed: false });
        }
        setState(null);
      }}
      onConfirm={(reason) => {
        settledRef.current = true;
        state.resolve({ confirmed: true, reason });
      }}
    />
  ) : null;

  return { confirm, confirmDialog };
}
