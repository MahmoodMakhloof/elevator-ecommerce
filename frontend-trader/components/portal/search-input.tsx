"use client";

import * as React from "react";
import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface SearchInputProps
  extends Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> {
  value: string;
  onChange: (value: string) => void;
  /**
   * Debounce `onChange` by this many ms (typing stays instant in the field).
   * Default 0 = call on every keystroke.
   */
  debounceMs?: number;
  className?: string;
}

/** Search field; icon at the inline start, clear button at the inline end. */
export function SearchInput({
  value,
  onChange,
  debounceMs = 0,
  placeholder,
  className,
  ...props
}: SearchInputProps) {
  const { t } = useI18n();
  const [draft, setDraft] = React.useState(value);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const emit = (next: string) => {
    setDraft(next);
    if (timer.current) clearTimeout(timer.current);
    if (debounceMs > 0) {
      timer.current = setTimeout(() => onChange(next), debounceMs);
    } else {
      onChange(next);
    }
  };

  return (
    <div className={cn("relative w-full sm:max-w-xs", className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        role="searchbox"
        aria-label={props["aria-label"] ?? t.ui.searchLabel}
        placeholder={placeholder ?? t.common.searchPlaceholder}
        value={draft}
        onChange={(e) => emit(e.target.value)}
        className="ps-9 pe-9 [&::-webkit-search-cancel-button]:hidden"
        {...props}
      />
      {draft ? (
        <button
          type="button"
          onClick={() => emit("")}
          aria-label={t.ui.clearSearch}
          className="absolute end-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
