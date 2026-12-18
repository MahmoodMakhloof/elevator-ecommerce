"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Download,
  FileText,
  HandCoins,
  History,
  LifeBuoy,
  ReceiptText,
  Wallet,
} from "lucide-react";

import { CreditStatusBanner } from "@/components/dashboard/CreditStatusBanner";
import { MoneyNav } from "@/components/dashboard/MoneyNav";
import { PayDuesPanel } from "@/components/dashboard/PayDuesPanel";
import {
  DateText,
  EmptyState,
  ErrorState,
  InfoList,
  InfoRow,
  Interpolated,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  Section,
  SegmentedControl,
  StatCard,
  StatusBadge,
  type ResponsiveColumn,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { byDueDate } from "@/lib/due-date";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import type {
  PlatformPaymentDetails,
  Statement,
  StatementEntry,
  TraderInvoiceDetail,
  TraderInvoiceLine,
  TraderInvoiceSummary,
  TraderPosition,
  UnpaidInvoice,
} from "@/lib/types/balance";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

const STATEMENT_PAGE_SIZE = 20;

/** Invoice row shape shared by the unpaid list (position) and the full list. */
interface InvoiceRow {
  id: string;
  number: string;
  amount: number;
  dueDate: string | null;
  status: UnpaidInvoice["status"];
}

/** Fill one `{key}` placeholder with a React node (e.g. «عليك للمنصة {amount}» → <Money>). */
function fill(template: string, key: string, node: React.ReactNode) {
  const [before, after = ""] = template.split(`{${key}}`);
  return (
    <>
      {before}
      {node}
      {after}
    </>
  );
}

/**
 * Fill several `{key}` placeholders with React nodes, keeping the Arabic text
 * around them intact (e.g. «عليك {dues} … والمنصة ماسكة لك {held} …»).
 */
function fillAll(template: string, nodes: Record<string, React.ReactNode>) {
  const keys = Object.keys(nodes);
  const parts = template.split(new RegExp(`\\{(${keys.join("|")})\\}`, "g"));
  return (
    <>
      {parts.map((part, index) =>
        // Odd indices are the captured placeholder names.
        index % 2 === 1 ? (
          <React.Fragment key={index}>{nodes[part]}</React.Fragment>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

function isOverdue(row: InvoiceRow) {
  if (row.status === "OVERDUE") return true;
  if (row.status !== "ISSUED" || !row.dueDate) return false;
  return new Date(row.dueDate).getTime() < Date.now();
}

async function saveBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}

export default function BalancePage() {
  const { t, locale } = useI18n();
  // The business's audience: a team member's own account role is CUSTOMER.
  const isFactory = useAuthStore((s) => s.portalRole() === "CABIN_MANUFACTURER");

  const [position, setPosition] = React.useState<TraderPosition | null>(null);
  const [positionError, setPositionError] = React.useState<unknown>(null);
  const [attempt, setAttempt] = React.useState(0);

  const [openInvoiceId, setOpenInvoiceId] = React.useState<string | null>(null);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    apiClient.getMyPosition().then(
      (data) => {
        if (cancelled) return;
        setPosition(data);
        setPositionError(null);
      },
      (err: unknown) => {
        if (!cancelled) setPositionError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const downloadPdf = async (id: string, number: string) => {
    setDownloadingId(id);
    try {
      const blob = await apiClient.downloadMyCommissionInvoicePdf(id);
      await saveBlob(blob, `${number}.pdf`);
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.balance.downloadFailed));
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.balance.title} description={t.balance.description} className="mb-0 md:mb-0" />
      <MoneyNav />

      {positionError && !position ? (
        <ErrorState
          title={t.balance.loadError}
          error={positionError}
          onRetry={() => {
            setPositionError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : !position ? (
        <LoadingState variant="page" />
      ) : (
        <>
          <PositionHero
            position={position}
            isFactory={isFactory}
            // Oldest due first: that is the one blocking new work. Paying happens in the invoice dialog.
            onPay={
              position.unpaidInvoices.length
                ? () =>
                    setOpenInvoiceId(
                      [...position.unpaidInvoices].sort(byDueDate)[0].id,
                    )
                : undefined
            }
          />

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label={t.balance.statYouOwe}
              value={<Money amount={position.youOwePlatform} />}
              // A zero here is only the whole story when nothing was netted out.
              hint={
                isNettedOut(position)
                  ? interpolate(t.balance.nettedNote, {
                      held: formatCurrency(position.heldForYou, locale),
                    })
                  : t.balance.statYouOweHint
              }
              icon={<ArrowUpRight />}
              tone={position.youOwePlatform > 0 ? "warning" : "neutral"}
              emphasis={position.youOwePlatform > 0}
            />
            <StatCard
              label={t.balance.statOwedToYou}
              value={<Money amount={position.platformOwesYou} />}
              hint={t.balance.statOwedToYouHint}
              icon={<ArrowDownLeft />}
              tone={position.platformOwesYou > 0 ? "success" : "neutral"}
              emphasis={position.platformOwesYou > 0}
            />
            <StatCard
              label={t.balance.statLastPayment}
              value={position.lastPayment ? <Money amount={position.lastPayment.amount} /> : t.balance.statNoPayment}
              hint={
                position.lastPayment
                  ? interpolate(t.balance.statLastPaymentHint, {
                      date: formatDate(position.lastPayment.date, { locale }),
                    })
                  : t.balance.statNoPaymentHint
              }
              icon={<CircleCheck />}
              tone="info"
            />
            <StatCard
              label={t.balance.statNextInvoice}
              value={<Money amount={position.nextInvoiceEstimate} />}
              hint={t.balance.statNextInvoiceHint}
              icon={<CalendarClock />}
              tone="primary"
            />
          </div>

          {position.creditLimit !== null || position.creditBlocked ? (
            <CreditStatusBanner
              hideAccountLink
              trader={{
                commissionBalance: position.youOwePlatform,
                effectiveCreditLimit: position.creditLimit,
                creditBlocked: position.creditBlocked,
              }}
            />
          ) : null}

          <InvoicesSection
            unpaid={position.unpaidInvoices}
            downloadingId={downloadingId}
            onOpen={setOpenInvoiceId}
            onDownload={downloadPdf}
          />

          <HowToPay
            onOpenInvoice={
              position.unpaidInvoices.length
                ? () => setOpenInvoiceId([...position.unpaidInvoices].sort(byDueDate)[0].id)
                : undefined
            }
          />

          <StatementSection isFactory={isFactory} />

          <HowItWorks isFactory={isFactory} />
        </>
      )}

      <InvoiceDialog
        invoiceId={openInvoiceId}
        onClose={() => setOpenInvoiceId(null)}
        downloading={openInvoiceId !== null && downloadingId === openInvoiceId}
        onDownload={downloadPdf}
      />
    </div>
  );
}

/**
 * «عليك للمنصة ٠» is not always the whole story: `youOwePlatform` is the net,
 * so it reads zero whenever held customer money covers the dues — next to
 * «الفاتورة الجاية تقريبًا ٩٠٠» that looks like a bug. True whenever the zero
 * is the result of a netting rather than of an empty account.
 */
function isNettedOut(position: TraderPosition) {
  return position.youOwePlatform === 0 && position.duesOutstanding > 0;
}

function PositionHero({ position, isFactory, onPay }: { position: TraderPosition; isFactory: boolean; onPay?: () => void }) {
  const { t } = useI18n();
  const { netDirection } = position;
  const netted = isNettedOut(position);

  const sentence =
    netDirection === "YOU_OWE_PLATFORM"
      ? fill(t.balance.youOwe, "amount", <Money amount={position.youOwePlatform} />)
      : netDirection === "PLATFORM_OWES_YOU"
        ? fill(t.balance.platformOwes, "amount", <Money amount={position.platformOwesYou} />)
        : netted
          ? t.balance.settledNetted
          : t.balance.settled;
  const hint =
    netDirection === "YOU_OWE_PLATFORM"
      ? t.balance.youOweHint
      : netDirection === "PLATFORM_OWES_YOU"
        ? // Money is owed to them, but dues are still open — netted off at
          // payout time, not forgiven. Say so instead of leaving the next
          // invoice estimate looking like a bill they will have to find cash for.
          netted
          ? fill(
              t.balance.platformOwesNettedHint,
              "dues",
              <Money amount={position.duesOutstanding} />,
            )
          : isFactory
            ? t.balance.platformOwesHintFactory
            : t.balance.platformOwesHint
        : netted
          ? fillAll(t.balance.settledNettedHint, {
              dues: <Money amount={position.duesOutstanding} />,
              held: <Money amount={position.heldForYou} />,
            })
          : t.balance.settledHint;

  // v2: the page's one raised surface (shadow-2, no border); the amount carries the colour.
  const tone = netDirection === "PLATFORM_OWES_YOU" ? "text-success" : netDirection === "YOU_OWE_PLATFORM" ? "text-signal-strong" : "text-muted-foreground";

  return (
    <section
      aria-live="polite"
      className="flex flex-col gap-4 rounded-[20px] bg-card p-5 shadow-2 sm:flex-row sm:items-center sm:p-6"
    >
      <span
        className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface [&_svg]:size-6", tone)}
        aria-hidden="true"
      >
        {netDirection === "SETTLED" ? <CircleCheck /> : <Wallet />}
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="text-sm font-medium text-muted-foreground">{t.balance.positionLabel}</p>
        <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">{sentence}</h2>
        <p className="max-w-2xl text-sm leading-relaxed text-foreground/80">{hint}</p>
        {position.creditBlocked ? (
          <p className="text-sm font-semibold text-destructive">{t.balance.creditBlockedHint}</p>
        ) : null}
      </div>
      {onPay ? (
        <Button variant="electric" size="lg" className="sm:ms-auto" onClick={onPay}>
          {t.balance.payDues}
        </Button>
      ) : null}
    </section>
  );
}

type InvoiceFilter = "unpaid" | "all";

function InvoicesSection({
  unpaid,
  downloadingId,
  onOpen,
  onDownload,
}: {
  unpaid: UnpaidInvoice[];
  downloadingId: string | null;
  onOpen: (id: string) => void;
  onDownload: (id: string, number: string) => void;
}) {
  const { t } = useI18n();
  const [filter, setFilter] = React.useState<InvoiceFilter>("unpaid");
  const [all, setAll] = React.useState<TraderInvoiceSummary[] | null>(null);
  const [allError, setAllError] = React.useState<unknown>(null);
  const [allAttempt, setAllAttempt] = React.useState(0);

  React.useEffect(() => {
    if (filter !== "all") return;
    let cancelled = false;
    apiClient.getMyCommissionInvoices().then(
      (data) => {
        if (cancelled) return;
        setAll(data);
        setAllError(null);
      },
      (err: unknown) => {
        if (!cancelled) setAllError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [filter, allAttempt]);

  const rows: InvoiceRow[] | null =
    filter === "unpaid"
      ? unpaid.map((inv) => ({ ...inv }))
      : all?.map((inv) => ({
          id: inv.id,
          number: inv.number ?? inv.invoiceNumber,
          amount: inv.amount,
          dueDate: inv.dueDate,
          status: inv.status,
        })) ?? null;

  const columns: ResponsiveColumn<InvoiceRow>[] = [
    {
      key: "number",
      header: t.balance.invoiceNumber,
      mobile: "title",
      cell: (r) => <bdi dir="ltr">{r.number}</bdi>,
    },
    {
      key: "status",
      header: t.balance.status,
      mobile: "badge",
      cell: (r) => <StatusBadge kind="invoice" status={isOverdue(r) ? "OVERDUE" : r.status} />,
    },
    {
      key: "amount",
      header: t.balance.amount,
      className: "text-end",
      cell: (r) => <Money amount={r.amount} className="font-semibold" />,
    },
    {
      key: "due",
      header: t.balance.dueDate,
      cell: (r) => {
        const late = isOverdue(r);
        return (
          <span className={cn("inline-flex items-center gap-1.5", late ? "font-semibold text-destructive" : "text-muted-foreground")}>
            <DateText value={r.dueDate} />
            {late ? <span className="text-xs">({t.balance.overdue})</span> : null}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: <span className="sr-only">{t.common.actions}</span>,
      className: "text-end",
      cell: (r) => (
        <span className="inline-flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpen(r.id)}>
            <FileText aria-hidden="true" />
            {t.balance.openInvoice}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDownload(r.id, r.number)}
            disabled={downloadingId === r.id}
          >
            <Download aria-hidden="true" />
            {downloadingId === r.id ? t.balance.downloading : t.balance.downloadPdf}
          </Button>
        </span>
      ),
    },
  ];

  return (
    <Section
      title={t.balance.invoicesTitle}
      description={t.balance.invoicesDescription}
      icon={<ReceiptText />}
      actions={
        <SegmentedControl
          value={filter}
          onChange={setFilter}
          ariaLabel={t.balance.invoicesFilterLabel}
          options={[
            { value: "unpaid", label: t.balance.invoicesUnpaid, count: unpaid.length },
            { value: "all", label: t.balance.invoicesAll },
          ]}
        />
      }
    >
      {filter === "all" && allError && !all ? (
        <ErrorState
          compact
          title={t.balance.invoicesLoadError}
          error={allError}
          onRetry={() => {
            setAllError(null);
            setAllAttempt((n) => n + 1);
          }}
        />
      ) : !rows ? (
        <LoadingState variant="table" />
      ) : (
        <ResponsiveTable
          data={rows}
          columns={columns}
          getRowKey={(r) => r.id}
          empty={
            <EmptyState
              compact
              icon={<ReceiptText />}
              title={filter === "unpaid" ? t.balance.invoicesEmpty : t.balance.invoicesAllEmpty}
              description={filter === "unpaid" ? t.balance.invoicesEmptyHint : undefined}
            />
          }
        />
      )}
    </Section>
  );
}

/**
 * Where to transfer. The platform account is one admin-owned record; until it
 * is filled in we say "ask support" rather than show half a bank account.
 */
function HowToPay({ onOpenInvoice }: { onOpenInvoice?: () => void }) {
  const { t } = useI18n();
  const [account, setAccount] = React.useState<PlatformPaymentDetails | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    apiClient.getPlatformPaymentDetails().then(
      (data) => {
        if (!cancelled) setAccount(data);
      },
      // A missing account is not an error worth a red box here: the copy below
      // already tells the supplier to ask support for the transfer details.
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const configured = account?.isConfigured ?? false;

  return (
    <Section
      title={t.balance.howToPayTitle}
      icon={<HandCoins />}
      actions={
        onOpenInvoice ? (
          <Button variant="outline" size="sm" onClick={onOpenInvoice}>
            <HandCoins aria-hidden="true" />
            {t.balance.howToPayAction}
          </Button>
        ) : null
      }
    >
      <div className="flex flex-col gap-4">
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          {configured ? t.balance.howToPayBody : t.balance.howToPayNoAccount}
        </p>
        <Link
          href="/dashboard/support/new"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LifeBuoy className="size-4" aria-hidden="true" />
          {t.balance.howToPaySupport}
        </Link>
        {configured && account ? (
          <InfoList className="max-w-3xl">
            <InfoRow label={t.balance.accountBank} value={account.bankName} />
            <InfoRow label={t.balance.accountName} value={account.accountName} />
            <InfoRow label={t.balance.accountNumber} value={account.accountNumber} ltr copyable />
            {account.iban ? <InfoRow label={t.balance.accountIban} value={account.iban} ltr copyable /> : null}
            {account.instapay ? (
              <InfoRow label={t.balance.accountInstapay} value={account.instapay} ltr copyable />
            ) : null}
            {account.notes ? <InfoRow label={t.balance.accountNotes} value={account.notes} stacked /> : null}
          </InfoList>
        ) : null}
      </div>
    </Section>
  );
}

function StatementSection({ isFactory }: { isFactory: boolean }) {
  const { t, locale } = useI18n();
  const [page, setPage] = React.useState(1);
  const [statement, setStatement] = React.useState<Statement | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [attempt, setAttempt] = React.useState(0);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiClient.getMyStatement(page, STATEMENT_PAGE_SIZE).then(
      (data) => {
        if (cancelled) return;
        setStatement(data);
        setError(null);
        setLoading(false);
      },
      (err: unknown) => {
        if (cancelled) return;
        setError(err);
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [page, attempt]);

  const detailFor = (entry: StatementEntry) => {
    const ref = entry.reference ?? entry.orderNumber ?? entry.invoiceNumber;
    const factoryDetail = isFactory
      ? (t.balance.entryDetailFactory as Partial<Record<string, string>>)[entry.type]
      : undefined;
    const factoryHint = isFactory
      ? (t.balance.entryHintFactory as Partial<Record<string, string>>)[entry.type]
      : undefined;
    const hint = factoryHint ?? t.balance.entryHint[entry.type];
    // The reference is an order/invoice number — Latin inside Arabic, so it is
    // isolated rather than left to drag the sentence's punctuation around.
    const detail: React.ReactNode = ref ? (
      <Interpolated template={factoryDetail ?? t.balance.entryDetail[entry.type]} values={{ ref }} />
    ) : (
      hint
    );
    return { detail, hint };
  };

  const columns: ResponsiveColumn<StatementEntry>[] = [
    {
      key: "date",
      header: t.balance.colDate,
      mobile: "subtitle",
      cell: (e) => <DateText value={e.date} className="text-muted-foreground" />,
    },
    {
      key: "movement",
      header: t.balance.colMovement,
      mobile: "title",
      cell: (e) => {
        const { detail, hint } = detailFor(e);
        return (
          <span className="flex min-w-0 flex-col gap-0.5" title={hint}>
            <span className="font-medium text-foreground">{t.balance.entry[e.type]}</span>
            <span className="whitespace-normal text-xs font-normal text-muted-foreground">{detail}</span>
          </span>
        );
      },
    },
    {
      key: "amount",
      header: t.balance.colAmount,
      className: "text-end",
      cell: (e) => (
        // The statement uses the platform's sign (positive = you owe). The trader
        // reads it from their side: money added to them is +, money owed is −.
        <Money
          amount={-e.amount}
          signed
          className={cn(
            "font-semibold",
            // Dues taken from held money are a deduction, not a debt — no warning colour.
            e.type === "DUES_TAKEN_FROM_HELD"
              ? "text-muted-foreground"
              : e.amount > 0
                ? "text-warning"
                : e.amount < 0
                  ? "text-success"
                  : undefined,
          )}
        />
      ),
    },
    {
      key: "after",
      header: t.balance.colBalanceAfter,
      className: "text-end",
      cell: (e) => <BalanceAfter value={e.balanceAfter} />,
    },
  ];

  const totalPages = statement?.totalPages ?? 0;

  return (
    <Section title={t.balance.statementTitle} description={t.balance.statementDescription} icon={<History />}>
      {error && !statement ? (
        <ErrorState
          compact
          title={t.balance.statementLoadError}
          error={error}
          onRetry={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : !statement ? (
        <LoadingState variant="table" />
      ) : (
        <div className={cn("flex flex-col gap-4", loading && "opacity-60 transition-opacity")} aria-busy={loading}>
          <ResponsiveTable
            data={statement.entries}
            columns={columns}
            getRowKey={(e) => e.id}
            empty={
              <EmptyState
                compact
                icon={<History />}
                title={t.balance.statementEmpty}
                description={t.balance.statementEmptyHint}
              />
            }
          />
          {totalPages > 1 ? (
            <nav aria-label={t.balance.pagination} className="flex items-center justify-between gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
              >
                <ChevronRight className="ltr:rotate-180" aria-hidden="true" />
                {t.common.previous}
              </Button>
              <span className="numeric text-sm text-muted-foreground">
                {interpolate(t.balance.pageOf, {
                  page: formatNumber(page, locale),
                  total: formatNumber(totalPages, locale),
                })}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
              >
                {t.common.next}
                <ChevronLeft className="ltr:rotate-180" aria-hidden="true" />
              </Button>
            </nav>
          ) : null}
        </div>
      )}
    </Section>
  );
}

function BalanceAfter({ value }: { value: number }) {
  const { t } = useI18n();
  if (Math.abs(value) < 0.5) return <span className="text-muted-foreground">{t.balance.balanceSettled}</span>;
  const template = value > 0 ? t.balance.balanceYouOwe : t.balance.balanceOwedToYou;
  return (
    <span className="whitespace-nowrap text-sm text-foreground">
      {fill(template, "amount", <Money amount={Math.abs(value)} className="font-medium" />)}
    </span>
  );
}

function HowItWorks({ isFactory }: { isFactory: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = React.useState(false);
  const steps = isFactory ? t.balance.howItWorksFactory : t.balance.howItWorksSupplier;
  const panelId = React.useId();
  return (
    <section className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start text-base font-semibold text-foreground transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
      >
        {t.balance.howItWorksTitle}
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <ol id={panelId} className="flex list-decimal flex-col gap-2 border-t border-border py-4 pe-4 ps-9 text-sm leading-relaxed text-muted-foreground sm:pe-5 sm:ps-10">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

function InvoiceDialog({
  invoiceId,
  onClose,
  downloading,
  onDownload,
}: {
  invoiceId: string | null;
  onClose: () => void;
  downloading: boolean;
  onDownload: (id: string, number: string) => void;
}) {
  const { t, locale } = useI18n();
  const [invoice, setInvoice] = React.useState<TraderInvoiceDetail | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (!invoiceId) return;
    let cancelled = false;
    setInvoice(null);
    setError(null);
    apiClient.getMyCommissionInvoice(invoiceId).then(
      (data) => {
        if (!cancelled) setInvoice(data);
      },
      (err: unknown) => {
        if (!cancelled) setError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [invoiceId, attempt]);

  const lineColumns: ResponsiveColumn<TraderInvoiceLine>[] = [
    {
      key: "order",
      header: t.balance.lineOrder,
      mobile: "title",
      cell: (l) => (l.orderNumber ? <bdi dir="ltr">{l.orderNumber}</bdi> : t.common.notAvailable),
    },
    {
      key: "status",
      header: t.balance.lineStatus,
      mobile: "badge",
      cell: (l) => <StatusBadge kind="commission" status={l.status} />,
    },
    {
      key: "delivered",
      header: t.balance.lineDeliveredAt,
      cell: (l) => <DateText value={l.deliveredAt} className="text-muted-foreground" />,
    },
    {
      key: "owed",
      header: t.balance.lineOwedToYou,
      className: "text-end",
      cell: (l) => <Money amount={l.amountOwedToSupplier} />,
    },
    {
      key: "dues",
      header: t.balance.lineDues,
      className: "text-end",
      cell: (l) => <Money amount={l.duesAmount} className="font-semibold" />,
    },
  ];

  const number = invoice?.number ?? invoice?.invoiceNumber ?? "";
  const periodText =
    invoice?.periodStart && invoice?.periodEnd
      ? interpolate(t.balance.invoicePeriodRange, {
          from: formatDate(invoice.periodStart, { locale }),
          to: formatDate(invoice.periodEnd, { locale }),
        })
      : null;

  return (
    <Dialog open={invoiceId !== null} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {invoice ? (
              <>
                {fill(t.balance.invoiceDialogTitle, "number", <bdi dir="ltr">{number}</bdi>)}
              </>
            ) : (
              t.balance.invoicesTitle
            )}
          </DialogTitle>
          <DialogDescription>{t.balance.invoiceDialogDescription}</DialogDescription>
        </DialogHeader>

        {error && !invoice ? (
          <ErrorState
            compact
            title={t.balance.invoiceLoadError}
            error={error}
            onRetry={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          />
        ) : !invoice ? (
          <LoadingState variant="detail" />
        ) : (
          <div className="flex flex-col gap-5">
            <InfoList>
              <InfoRow label={t.balance.status} value={<StatusBadge kind="invoice" status={invoice.status} />} />
              <InfoRow label={t.balance.invoiceTotal} value={<Money amount={invoice.amount} className="font-semibold" />} />
              <InfoRow label={t.balance.invoiceIssuedAt} value={invoice.issuedAt ? <DateText value={invoice.issuedAt} /> : null} />
              <InfoRow label={t.balance.dueDate} value={invoice.dueDate ? <DateText value={invoice.dueDate} /> : null} />
              {invoice.paidAt ? <InfoRow label={t.balance.invoicePaidAt} value={<DateText value={invoice.paidAt} />} /> : null}
              {periodText ? <InfoRow label={t.balance.invoicePeriod} value={periodText} /> : null}
            </InfoList>

            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-foreground">{t.balance.invoiceLines}</h3>
              <ResponsiveTable
                data={invoice.lines}
                columns={lineColumns}
                getRowKey={(l) => `${l.orderNumber ?? ""}-${l.deliveredAt ?? ""}-${l.duesAmount}`}
                empty={<EmptyState compact icon={<ReceiptText />} title={t.balance.invoiceNoLines} />}
              />
            </div>
            {invoice.status === "ISSUED" || invoice.status === "OVERDUE" ? (
              <PayDuesPanel invoiceId={invoice.id} onPaid={() => setAttempt((n) => n + 1)} />
            ) : null}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t.common.close}
          </Button>
          {invoice ? (
            <Button onClick={() => onDownload(invoice.id, number)} disabled={downloading}>
              <Download aria-hidden="true" />
              {downloading ? t.balance.downloading : t.balance.downloadPdf}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
