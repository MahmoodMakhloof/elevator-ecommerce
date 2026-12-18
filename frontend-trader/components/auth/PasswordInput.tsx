"use client";

import * as React from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";

import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";

/** Password field with show/hide toggle (inline end) and a Caps Lock hint. */
export const PasswordInput = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  function PasswordInput({ onKeyDown, onKeyUp, onBlur, ...props }, ref) {
    const { t } = useI18n();
    const [show, setShow] = React.useState(false);
    const [caps, setCaps] = React.useState(false);
    const track = (e: React.KeyboardEvent<HTMLInputElement>) =>
      setCaps(e.getModifierState?.("CapsLock") ?? false);

    return (
      <div className="flex flex-col gap-1.5">
        <div className="relative">
          <Input
            ref={ref}
            type={show ? "text" : "password"}
            dir="ltr"
            className="pr-10 text-start"
            onKeyDown={(e) => {
              track(e);
              onKeyDown?.(e);
            }}
            onKeyUp={(e) => {
              track(e);
              onKeyUp?.(e);
            }}
            onBlur={(e) => {
              setCaps(false);
              onBlur?.(e);
            }}
            {...props}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? t.auth.login.hidePassword : t.auth.login.showPassword}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {caps ? (
          <p className="flex items-center gap-1.5 text-xs font-medium text-warning">
            <AlertCircle className="size-3.5" aria-hidden="true" />
            {t.auth.login.capsLockOn}
          </p>
        ) : null}
      </div>
    );
  }
);
