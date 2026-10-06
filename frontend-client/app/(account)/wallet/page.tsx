"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { WalletTopUpCard } from "@/components/wallet/WalletTopUpCard";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import { formatCurrency, formatDate, cn } from "@/lib/utils";

interface WalletData {
  balance: number;
  currency: string;
  isInDebt: boolean;
}

interface WalletTransaction {
  id: string;
  type: string;
  reason: string;
  amount: number;
  balanceAfter: number;
  description?: string;
  createdAt: string;
}

interface TransactionsData {
  data: WalletTransaction[];
  total: number;
  page: number;
  pageSize: number;
}

export default function WalletPage() {
  const { t, locale } = useI18n();
  const tw = t.wallet;
  const { ready: authReady } = useRequireAuth();

  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [walletData, txData] = await Promise.all([
        apiClient.getWallet() as Promise<WalletData>,
        apiClient.getWalletTransactions(1) as Promise<TransactionsData>,
      ]);
      setWallet(walletData);
      setTransactions(txData.data ?? []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady) {
      load();
    }
  }, [authReady, load]);

  const reasonLabel = (reason: string) => {
    const key = reason as keyof typeof tw.reasons;
    return tw.reasons[key] ?? reason;
  };

  const balanceAfterLabel = locale === "ar" ? "الرصيد بعدها" : "Balance after";

  if (!authReady) {
    return (
      <PageContainer>
        <WalletSkeleton withHeader />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={tw.title}
        description={
          locale === "ar"
            ? "اشحن محفظتك وتابع حركاتك المالية."
            : "Top up your wallet and track your transactions."
        }
      />

      {loading ? (
        <WalletSkeleton />
      ) : error ? (
        <ErrorState
          title={
            locale === "ar"
              ? "تعذّر تحميل بيانات المحفظة"
              : "We couldn't load your wallet"
          }
          description={
            locale === "ar"
              ? "حدث خطأ غير متوقع. حاول مرة أخرى."
              : "Something went wrong. Please try again."
          }
          onRetry={load}
        />
      ) : (
        <div className="space-y-8">
          {/* Balance hero */}
          {wallet && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <Card className="overflow-hidden border-0 bg-navy text-navy-foreground">
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6">
                  <div className="flex items-center gap-4">
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-navy-foreground/10 text-navy-foreground">
                      <Wallet className="size-6" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <p className="text-small font-medium text-navy-foreground/75">
                        {tw.balance}
                      </p>
                      <p className="text-h1 font-bold tabular-nums text-navy-foreground" dir="ltr">
                        {formatCurrency(wallet.balance)}
                      </p>
                    </div>
                  </div>
                  {wallet.isInDebt && (
                    <Badge
                      variant="destructive"
                      className="self-start whitespace-normal text-small sm:self-auto dark:text-destructive-foreground dark:ring-1 dark:ring-destructive"
                    >
                      <AlertTriangle aria-hidden />
                      {tw.inDebt}
                    </Badge>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* Top-up card */}
          <WalletTopUpCard onDone={load} />

          {/* Transaction history */}
          <section className="space-y-4">
            <h2 className="text-h3 text-foreground">{tw.history}</h2>

            {transactions.length === 0 ? (
              <EmptyState
                icon={<Wallet />}
                title={tw.empty}
                description={
                  locale === "ar"
                    ? "ستظهر هنا جميع حركاتك المالية بعد أول شحن أو معاملة."
                    : "All your financial transactions will appear here after your first top-up or order."
                }
              />
            ) : (
              <>
                {/* Phones: one card per transaction */}
                <ul className="space-y-3 md:hidden">
                  {transactions.map((tx) => {
                    // amount is always a positive magnitude; direction comes from type.
                    const isCredit = tx.type === "CREDIT";
                    return (
                      <li key={tx.id}>
                        <Card>
                          <CardContent className="flex items-start justify-between gap-3 p-4">
                            <div className="flex min-w-0 items-start gap-3">
                              <TxIcon isCredit={isCredit} />
                              <div className="min-w-0">
                                <p className="text-small font-medium text-foreground">
                                  {reasonLabel(tx.reason)}
                                </p>
                                {tx.description && (
                                  <p className="text-caption text-muted-foreground">
                                    {tx.description}
                                  </p>
                                )}
                                <p className="text-caption text-muted-foreground">
                                  {formatDate(tx.createdAt, locale)}
                                </p>
                              </div>
                            </div>
                            <div className="shrink-0 text-end">
                              <p
                                className={cn(
                                  "font-semibold tabular-nums",
                                  isCredit ? "text-success" : "text-destructive"
                                )}
                                dir="ltr"
                              >
                                {isCredit ? "+" : ""}
                                {formatCurrency(tx.amount)}
                              </p>
                              <p className="text-caption text-muted-foreground">
                                {balanceAfterLabel}{" "}
                                <span className="tabular-nums" dir="ltr">
                                  {formatCurrency(tx.balanceAfter)}
                                </span>
                              </p>
                            </div>
                          </CardContent>
                        </Card>
                      </li>
                    );
                  })}
                </ul>

                {/* md+: table */}
                <Table wrapperClassName="hidden md:block">
                  <THead>
                    <tr>
                      <TH>{locale === "ar" ? "الحركة" : "Transaction"}</TH>
                      <TH>{locale === "ar" ? "التاريخ" : "Date"}</TH>
                      <TH className="text-end">{locale === "ar" ? "المبلغ" : "Amount"}</TH>
                      <TH className="text-end">{balanceAfterLabel}</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {transactions.map((tx) => {
                      // amount is always a positive magnitude; direction comes from type.
                      const isCredit = tx.type === "CREDIT";
                      return (
                        <TR key={tx.id}>
                          <TD>
                            <div className="flex min-w-0 items-center gap-3">
                              <TxIcon isCredit={isCredit} />
                              <div className="min-w-0">
                                <p className="font-medium text-foreground">
                                  {reasonLabel(tx.reason)}
                                </p>
                                {tx.description && (
                                  <p className="text-caption text-muted-foreground">
                                    {tx.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          </TD>
                          <TD className="whitespace-nowrap text-muted-foreground">
                            {formatDate(tx.createdAt, locale)}
                          </TD>
                          <TD className="text-end">
                            <span
                              className={cn(
                                "whitespace-nowrap font-semibold tabular-nums",
                                isCredit ? "text-success" : "text-destructive"
                              )}
                              dir="ltr"
                            >
                              {isCredit ? "+" : ""}
                              {formatCurrency(tx.amount)}
                            </span>
                          </TD>
                          <TD className="text-end">
                            <span className="whitespace-nowrap tabular-nums text-muted-foreground" dir="ltr">
                              {formatCurrency(tx.balanceAfter)}
                            </span>
                          </TD>
                        </TR>
                      );
                    })}
                  </TBody>
                </Table>
              </>
            )}
          </section>
        </div>
      )}
    </PageContainer>
  );
}

function TxIcon({ isCredit }: { isCredit: boolean }) {
  return (
    <div
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full",
        isCredit ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"
      )}
    >
      {isCredit ? (
        <ArrowDownLeft className="size-4" aria-hidden />
      ) : (
        <ArrowUpRight className="size-4" aria-hidden />
      )}
    </div>
  );
}

function WalletSkeleton({ withHeader = false }: { withHeader?: boolean }) {
  return (
    <div className="space-y-8">
      {withHeader && (
        <div className="space-y-3 border-b border-border pb-6">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
      )}
      <Skeleton className="h-28 w-full rounded-md" />
      <Skeleton className="h-48 w-full rounded-md" />
      <div className="space-y-2">
        <Skeleton className="h-6 w-32" />
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-md" />
        ))}
      </div>
    </div>
  );
}
