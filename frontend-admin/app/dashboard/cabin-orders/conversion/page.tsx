"use client";

import { useAsync } from "@/lib/use-async";
import { ErrorState, LoadingState, Money, PageHeader, StatCard } from "@/components/admin";
import { commerceAdminApi } from "@/lib/commerce";

/**
 * Cabin Studio funnel: saved designs → orders → funded → delivered, plus the
 * abandoned-design reminder (setting cabin_design_reminder_hours) and how many
 * reminded designs were ordered afterwards.
 */
export default function CabinConversionPage() {
  const { data, error, loading, reload } = useAsync(() => commerceAdminApi.cabinConversion(), []);
  return (
    <div>
      <PageHeader backHref="/dashboard/cabin-orders" backLabel="طلبات الكبائن" title="تحويل التصاميم إلى طلبات" description="كم تصميماً في الاستوديو صار طلباً مدفوع العربون ثم تسلّمه العميل." />
      {loading && !data ? (
        <LoadingState variant="detail" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="التصاميم المحفوظة" value={data.designs} />
          <StatCard label="صارت طلبات" value={`${data.ordered} (${data.conversionPct}%)`} />
          <StatCard label="دُفع عربونها" value={`${data.funded} (${data.fundedPct}%)`} />
          <StatCard label="تم تسليمها" value={data.delivered} />
          <StatCard label="تصاميم بلا طلب" value={data.abandoned} />
          <StatCard label="أُرسل لها تذكير" value={data.reminded} />
          <StatCard label="طُلبت بعد التذكير" value={`${data.remindedThenOrdered} (${data.reminderConversionPct}%)`} />
          <StatCard label="قيمة الطلبات القائمة" value={<Money amount={data.orderValue} />} />
        </div>
      ) : null}
    </div>
  );
}
