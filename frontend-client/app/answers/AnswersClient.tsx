"use client";

/**
 * «بانتظار إجابتك»: every deal question and rating Montra is waiting for
 * (GET /me/pending-answers), newest first. Each row opens the page that
 * answers it; answering stays on that page.
 */
import Link from "next/link";
import { CheckCheck, ChevronLeft, ChevronRight, Handshake, MessageCircleQuestion, Star } from "lucide-react";
import { AppBar } from "@/components/v2/AppBar";
import { ErrorState, OfflineBanner, SignInState, StateView, useOnReconnect } from "@/components/v2/StateView";
import { usePendingAnswers } from "@/components/v10/PendingAnswers";
import { useAuthStore } from "@/lib/store/auth.store";
import { useV10, v10Date } from "@/lib/i18n/v10";
import { pendingAnswerHref } from "@/lib/pending-answers";

export function AnswersClient() {
  const c = useV10();
  const { sessionState } = useAuthStore();
  const { data, error, reload } = usePendingAnswers();
  useOnReconnect(() => void reload());
  const Chevron = c.ar ? ChevronLeft : ChevronRight;

  if (sessionState === "anonymous") return <SignInState redirect="/answers" />;

  return (
    <div data-v2 className="min-h-[100dvh] bg-background pb-8 lg:min-h-0">
      <AppBar back={{ href: "/", label: c.common.close }} title={c.answers.title} />
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-4 lg:px-8 lg:pt-8">
        <OfflineBanner />
        {!data && error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : !data ? (
          <ul aria-busy className="m-0 flex list-none flex-col gap-3 p-0">
            {[0, 1, 2].map((i) => (
              <li key={i} className="skeleton h-[72px] rounded-lg" />
            ))}
          </ul>
        ) : data.items.length === 0 ? (
          <StateView
            icon={<CheckCheck strokeWidth={1.75} />}
            title={c.answers.empty}
            body={c.answers.emptyBody}
            className="rounded-lg bg-card shadow-1"
          />
        ) : (
          <>
            <p className="m-0 text-sm text-muted-foreground">{c.answers.intro}</p>
            <ul data-testid="pending-answers" className="m-0 flex list-none flex-col divide-y divide-divider rounded-lg bg-card p-0 shadow-1">
              {data.items.map((a) => {
                const rating = a.type.startsWith("RATE_");
                return (
                  <li key={`${a.type}:${a.id}`}>
                    <Link
                      href={pendingAnswerHref(a)}
                      className="focus-ring flex min-h-[72px] items-center gap-3 rounded-lg px-4 py-3 transition-colors duration-200 hover:bg-muted"
                    >
                      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text [&_svg]:size-5">
                        {rating ? <Star strokeWidth={1.75} /> : a.type === "MARKET_DEAL" ? <MessageCircleQuestion strokeWidth={1.75} /> : <Handshake strokeWidth={1.75} />}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-[15px] font-semibold">{c.answers.types[a.type] ?? c.answers.entry}</span>
                        <span className="truncate text-[13px] text-muted-foreground">
                          {[a.title, v10Date(a.dueAt, c.ar)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="shrink-0 text-[13px] font-semibold text-action-text">{c.answers.answer}</span>
                      <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
