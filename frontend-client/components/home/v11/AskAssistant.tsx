"use client";

/**
 * «اسأل مساعد مونترا»: the field that opens the floating assistant with the
 * question already sent (openChat(message)). Used by the guest hero and the
 * signed-in role homes, so the assistant is one tap away on every home.
 */
import { useState, type FormEvent } from "react";
import { Bot } from "lucide-react";
import { openChat } from "@/lib/chat/open";
import { useHomeCopy } from "@/lib/i18n/home";
import { cn } from "@/lib/utils";

export function AskAssistant({
  id = "home-ask",
  className,
  size = "lg",
  placeholder,
}: {
  id?: string;
  className?: string;
  size?: "md" | "lg";
  /** A role's own hint (technician, company); the guest one by default. */
  placeholder?: string;
}) {
  const c = useHomeCopy();
  const [question, setQuestion] = useState("");
  const ask = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    openChat(question);
    setQuestion("");
  };
  return (
    <form role="search" onSubmit={ask} className={cn("w-full", className)}>
      <div className={cn("flex items-center gap-2 rounded-lg bg-card pe-2 ps-4 text-foreground shadow-2 focus-within:ring-2 focus-within:ring-action/40", size === "lg" ? "h-14 lg:h-16" : "h-14")}>
        <Bot aria-hidden className="size-6 shrink-0 text-action" strokeWidth={1.75} />
        <label htmlFor={id} className="sr-only">
          {c.hero.askLabel}
        </label>
        <input
          id={id}
          data-testid={`${id}-input`}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={placeholder ?? c.hero.askShort}
          title={placeholder ?? c.hero.askPlaceholder}
          maxLength={500}
          enterKeyHint="send"
          className={cn("field-bare h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-sm placeholder:text-muted-foreground", !placeholder && "lg:placeholder:text-base")}
        />
        <button
          type="submit"
          data-testid={`${id}-submit`}
          className={cn(
            "focus-ring press inline-flex h-11 shrink-0 items-center rounded-md bg-action px-4 text-[15px] lg:px-5 font-semibold text-action-foreground hover:bg-action-hover",
            size === "lg" && "lg:h-12 lg:px-6",
          )}
        >
          {c.hero.ask}
        </button>
      </div>
    </form>
  );
}
