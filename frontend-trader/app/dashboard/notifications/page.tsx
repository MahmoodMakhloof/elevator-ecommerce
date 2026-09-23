"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "react-hot-toast";

import {
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
} from "@/components/portal";
import { NotificationItem } from "@/components/shell/NotificationItem";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n";
import { useNotificationsStore } from "@/lib/store/notifications.store";

type Filter = "all" | "unread";

/** Notification inbox (both audiences). The bell links here. */
export default function NotificationsPage() {
  const { t } = useI18n();
  const { items, unreadCount, loadItems, markAllRead } = useNotificationsStore();
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [marking, setMarking] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await loadItems();
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [loadItems]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = filter === "unread" ? items.filter((n) => !n.read) : items;
  const localUnread = items.filter((n) => !n.read).length;

  const handleMarkAll = async () => {
    setMarking(true);
    try {
      await markAllRead();
      toast.success(t.notifications.markedAllRead);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        title={t.notifications.title}
        description={t.notifications.subtitle}
        actions={
          <Button variant="outline" size="sm" onClick={handleMarkAll} disabled={marking || (unreadCount === 0 && localUnread === 0)}>
            <CheckCheck aria-hidden="true" />
            {t.notifications.markAllRead}
          </Button>
        }
      />

      <FilterTabs<Filter>
        className="mb-4"
        value={filter}
        onChange={setFilter}
        ariaLabel={t.common.filter}
        options={[
          { value: "all", label: t.notifications.filterAll },
          { value: "unread", label: t.notifications.filterUnread, count: localUnread },
        ]}
      />

      {loading && items.length === 0 ? (
        <LoadingState variant="list" count={6} />
      ) : error && items.length === 0 ? (
        <ErrorState error={error} onRetry={load} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Bell />}
          title={filter === "unread" ? t.notifications.emptyUnread : t.notifications.empty}
          description={filter === "unread" ? undefined : t.notifications.emptyDescription}
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card shadow-sm">
          {visible.map((n) => (
            <li key={n.id}>
              <NotificationItem notification={n} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
