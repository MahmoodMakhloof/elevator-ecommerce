"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { WalletTopUpCard } from "@/components/wallet/WalletTopUpCard";
import { WalletWithdrawCard } from "@/components/wallet/WalletWithdrawCard";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import { formatCreditAmount, formatCurrency, formatDate, cn } from "@/lib/utils";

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

  if (!authReady) {
    return (
      <PageContainer>
        <WalletSkeleton />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        breadcrumb={
          <Badge variant="outline" className="uppercase tracking-wide">
            {t.common.myAccount}
          </Badge>
        }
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
        <div className="space-y-5">
          {/* Balance card */}
          {wallet && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <Card
                className={cn(
                  "overflow-hidden",
                  wallet.isInDebt
                    ? "border-destructive/40 bg-destructive/5"
                    : "border-primary/30 bg-primary/5"
                )}
              >
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "flex size-12 shrink-0 items-center justify-center rounded-full",
                        wallet.isInDebt
                          ? "bg-destructive/10 text-destructive"
                          : "bg-primary/10 text-primary"
                      )}
                    >
                      <Wallet className="size-6" />
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {tw.balance}
                      </p>
                      <p
                        className={cn(
                          "text-3xl font-bold tabular-nums",
                          wallet.isInDebt ? "text-destructive" : "text-foreground"
                        )}
                        dir="ltr"
                      >
                        {formatCurrency(wallet.balance, locale, wallet.currency || "EGP")}
                      </p>
                    </div>
                  </div>
                  {wallet.isInDebt && (
                    <p className="text-sm font-medium text-destructive">{tw.inDebt}</p>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* Top-up card */}
          <WalletTopUpCard onDone={load} />
          {wallet && <WalletWithdrawCard balance={Math.max(0, Number(wallet.balance) || 0)} currency={wallet.currency || "EGP"} onDone={load} />}

          {/* Transaction history */}
          <section>
            <h2 className="mb-4 text-base font-semibold text-foreground">{tw.history}</h2>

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
              <div className="divide-y divide-border rounded-lg border border-border bg-card">
                {transactions.map((tx, idx) => {
                  // amount is always a positive magnitude; direction comes from type.
                  const isCredit = tx.type === "CREDIT";
                  return (
                    <motion.div
                      key={tx.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.3,
                        delay: Math.min(idx * 0.04, 0.2),
                      }}
                      className="flex items-center justify-between gap-4 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-full",
                            isCredit
                              ? "bg-success/10 text-success"
                              : "bg-destructive/10 text-destructive"
                          )}
                        >
                          {isCredit ? (
                            <ArrowDownLeft className="size-4" />
                          ) : (
                            <ArrowUpRight className="size-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {reasonLabel(tx.reason)}
                          </p>
                          {tx.description && (
                            <p className="truncate text-xs text-muted-foreground">
                              {tx.description}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {formatDate(tx.createdAt, locale)}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-end">
                        <p
                          className={cn(
                            "tabular-nums font-semibold",
                            isCredit ? "text-success" : "text-destructive"
                          )}
                          dir="ltr"
                        >
                          {isCredit
                            ? formatCreditAmount(tx.amount, locale, wallet?.currency || "EGP")
                            : formatCurrency(tx.amount, locale, wallet?.currency || "EGP")}
                        </p>
                        <p className="text-xs text-muted-foreground" dir="ltr">
                          {formatCurrency(tx.balanceAfter, locale, wallet?.currency || "EGP")}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </PageContainer>
  );
}

function WalletSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-3 border-b border-border pb-6">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <Skeleton className="h-28 w-full rounded-lg" />
      <Skeleton className="h-48 w-full rounded-lg" />
      <div className="space-y-2">
        <Skeleton className="h-6 w-32" />
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
