"use client";

import * as React from "react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface PromptOptions {
  title: React.ReactNode;
  description?: React.ReactNode;
  label: React.ReactNode;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: React.ReactNode;
  required?: boolean;
  /** Shown when a required value is empty. GLOSSARY: "<noun> مطلوب" (e.g. "السبب مطلوب"); defaults to the generic "هذا الحقل مطلوب". */
  requiredMessage?: string;
  multiline?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  /** Text direction of the field, e.g. "ltr" for URLs, codes and emails. */
  dir?: "ltr" | "rtl" | "auto";
  validate?: (value: string) => string | null;
}

/**
 * Replacement for window.prompt. Resolves the trimmed value, or null on cancel.
 *   const { prompt, dialog } = usePrompt();
 *   const reason = await prompt({ title: "رفض الإيصال", label: "سبب الرفض" });
 *   return <>{…}{dialog}</>;
 */
export function usePrompt() {
  const [state, setState] = React.useState<(PromptOptions & { resolve: (v: string | null) => void }) | null>(null);
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const id = React.useId();

  // The open prompt's resolver. A second prompt() while one is open cancels the first (resolves null)
  // instead of orphaning its promise.
  const pendingRef = React.useRef<((v: string | null) => void) | null>(null);

  const prompt = React.useCallback((opts: PromptOptions) => new Promise<string | null>((resolve) => {
    pendingRef.current?.(null);
    pendingRef.current = resolve;
    setValue(opts.defaultValue ?? "");
    setError(null);
    setState({ required: true, ...opts, resolve });
  }), []);

  const close = (result: string | null) => {
    if (state && pendingRef.current === state.resolve) pendingRef.current = null;
    state?.resolve(result);
    setState(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // The dialog is portalled, but React still bubbles the submit to any
    // <form> that renders the hook (e.g. an editor inside a page form).
    e.stopPropagation();
    if (!state) return;
    const v = value.trim();
    if (state.required && !v) return setError(state.requiredMessage ?? "هذا الحقل مطلوب");
    const msg = state.validate?.(v) ?? null;
    if (msg) return setError(msg);
    close(v);
  };

  const dialog = (
    <Dialog open={!!state} onOpenChange={(o) => { if (!o) close(null); }}>
      <DialogContent className="sm:max-w-md">
        {state && (
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{state.title}</DialogTitle>
              {state.description && <DialogDescription>{state.description}</DialogDescription>}
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor={id}>{state.label}</Label>
              {state.multiline ? (
                <Textarea id={id} autoFocus value={value} placeholder={state.placeholder} dir={state.dir}
                  onChange={(e) => { setValue(e.target.value); setError(null); }} aria-invalid={!!error} />
              ) : (
                <Input id={id} autoFocus value={value} placeholder={state.placeholder} inputMode={state.inputMode} dir={state.dir}
                  onChange={(e) => { setValue(e.target.value); setError(null); }} aria-invalid={!!error} />
              )}
              {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => close(null)}>إلغاء</Button>
              <Button type="submit">{state.confirmLabel ?? "تأكيد"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );

  return { prompt, dialog };
}
