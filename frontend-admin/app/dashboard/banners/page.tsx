"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Image as ImageIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";

import { Banner } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { fullImageUrl } from "@/lib/content";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

/** Display order first; banners without one fall back to newest first. */
function sortBanners(list: Banner[]): Banner[] {
  return [...list].sort((a, b) => {
    if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
}

function BannerThumb({ banner }: { banner: Banner }) {
  const [failed, setFailed] = useState(false);
  const src = fullImageUrl(banner.image);
  return (
    <span className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted">
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <ImageIcon className="size-4 text-muted-foreground" aria-hidden="true" />
      )}
    </span>
  );
}

export default function BannersPage() {
  const { confirm, confirmDialog } = useConfirm();
  const { data, error, loading, reload } = useAsync(
    async () => sortBanners(((await apiClient.getBanners()) as Banner[] | null) ?? []),
    [],
  );
  const banners = useMemo(() => data ?? [], [data]);
  const [busyId, setBusyId] = useState<string | null>(null);

  // A failed reload (after a toggle or delete) keeps the previous rows; say so.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const refreshing = loading && !!data;
  const rowsDisabled = refreshing || busyId !== null;

  const handleDelete = async (banner: Banner) => {
    const { confirmed } = await confirm({
      title: "حذف البانر؟",
      description: `سيُحذف البانر «${banner.title}» من الصفحة الرئيسية. لن تتمكن من التراجع عن هذا الإجراء.`,
      confirmLabel: "حذف",
      tone: "destructive",
    });
    if (!confirmed) return;

    setBusyId(banner.id);
    try {
      await apiClient.deleteBanner(banner.id);
      toast.success("تم حذف البانر");
      void reload();
    } catch (e) {
      toast.error(`تعذّر حذف البانر: ${apiErrorText(e)}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStatus = async (banner: Banner) => {
    setBusyId(banner.id);
    try {
      await apiClient.updateBanner(banner.id, { isActive: !banner.isActive });
      toast.success(banner.isActive ? "تم إيقاف البانر" : "تم تفعيل البانر");
      void reload();
    } catch (e) {
      toast.error(`تعذّر تحديث البانر: ${apiErrorText(e)}`);
    } finally {
      setBusyId(null);
    }
  };

  const newBannerButton = (label: string, variant: "electric" | "outline") => (
    <Button asChild variant={variant}>
      <Link href="/dashboard/banners/new">
        <Plus aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );

  const active = banners.filter((b) => b.isActive).length;

  return (
    <div>
      <PageHeader
        title="البانرات"
        description={
          banners.length > 0
            ? `${formatNumber(banners.length)} بانر في الصفحة الرئيسية، ${formatNumber(active)} منها نشط`
            : "إدارة بانرات الصفحة الرئيسية"
        }
        actions={newBannerButton("إضافة بانر", "electric")}
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={banners}
            getRowKey={(b) => b.id}
            empty={
              <EmptyState
                icon={<ImageIcon />}
                title="لا توجد بانرات"
                description="أضف بانرًا ليظهر في أعلى الصفحة الرئيسية للمتجر."
                action={newBannerButton("إنشاء أول بانر", "outline")}
              />
            }
            columns={[
              {
                key: "banner",
                header: "البانر",
                mobile: "title",
                cell: (banner) => (
                  <span className="flex min-w-0 items-center gap-3">
                    <BannerThumb banner={banner} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium text-foreground" dir="auto">
                        {banner.title}
                      </span>
                      {banner.titleAr ? (
                        <span className="truncate text-xs font-normal text-muted-foreground" dir="rtl">
                          {banner.titleAr}
                        </span>
                      ) : null}
                    </span>
                  </span>
                ),
              },
              {
                key: "status",
                header: "الحالة",
                mobile: "badge",
                cell: (banner) => <StatusBadge status={banner.isActive ? "ACTIVE" : "INACTIVE"} />,
              },
              {
                key: "description",
                header: "الوصف",
                className: "max-w-[18rem]",
                cell: (banner) =>
                  banner.description ? (
                    <span className="line-clamp-2 text-sm text-muted-foreground" dir="auto">
                      {banner.description}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
              },
              {
                key: "link",
                header: "رابط الوجهة",
                className: "max-w-[14rem]",
                cell: (banner) =>
                  banner.link ? (
                    <a
                      href={banner.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate rounded-sm text-xs text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <bdi dir="ltr">{banner.link}</bdi>
                    </a>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
              },
              {
                key: "order",
                header: "الترتيب",
                cell: (banner) =>
                  banner.order !== undefined ? (
                    <span className="numeric">{formatNumber(banner.order)}</span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
              },
              {
                key: "actions",
                header: "الإجراءات",
                className: "text-end",
                cell: (banner) => (
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="icon-sm" asChild>
                      <Link href={`/dashboard/banners/${banner.id}/edit`} aria-label={`تعديل ${banner.title}`}>
                        <Pencil aria-hidden="true" />
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => void handleToggleStatus(banner)}
                      disabled={rowsDisabled}
                      aria-label={banner.isActive ? `إيقاف ${banner.title}` : `تفعيل ${banner.title}`}
                      title={banner.isActive ? "إيقاف البانر" : "تفعيل البانر"}
                    >
                      {banner.isActive ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => void handleDelete(banner)}
                      disabled={rowsDisabled}
                      aria-label={`حذف ${banner.title}`}
                      title="حذف البانر"
                    >
                      <Trash2 className="text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {confirmDialog}
    </div>
  );
}
