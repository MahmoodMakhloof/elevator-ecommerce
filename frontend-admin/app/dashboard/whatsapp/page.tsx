"use client";

import { useCallback, useEffect, useState } from "react";
import { PowerOff } from "lucide-react";
import { apiClient, type WhatsAppConfig, type WhatsAppStatus } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader, LoadingState, ErrorState } from "@/components/admin";
import { ConnectionCard } from "./ConnectionCard";
import { ControlsCard } from "./ControlsCard";
import { Inbox } from "./Inbox";
import { usePolling, errorMessage } from "./whatsapp-utils";

export default function WhatsAppPage() {
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadStatus = useCallback(async (initial = false) => {
    try {
      setStatus(await apiClient.getWhatsAppStatus());
      setLoadError(null);
    } catch (error) {
      if (initial) setLoadError(errorMessage(error, "تعذّر تحميل حالة واتساب"));
    } finally {
      if (initial) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus(true);
  }, [loadStatus]);

  // Slow background refresh keeps the stats and connection badge honest
  // (e.g. the phone went offline). The connection card polls faster on its
  // own while a QR scan is in progress.
  usePolling(() => void loadStatus(false), 30000, status?.enabled === true);

  const handleConfig = (config: WhatsAppConfig) =>
    setStatus((s) => (s ? { ...s, config } : s));

  const header = (
    <PageHeader
      title="واتساب"
      description="ربط رقم مونترا، والتحكم في البوت والإشعارات، والرد على محادثات العملاء والموردين."
      className="mb-0"
    />
  );

  if (loading) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingState variant="cards" />
      </div>
    );
  }

  if (!status) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorState
          title="تعذّر تحميل حالة واتساب"
          description={loadError ?? undefined}
          onRetry={() => {
            setLoading(true);
            void loadStatus(true);
          }}
        />
      </div>
    );
  }

  if (!status.enabled) {
    return (
      <div className="space-y-6">
        {header}
        <Card>
          <CardContent className="flex items-start gap-4 p-6">
            <PowerOff className="mt-1 h-6 w-6 shrink-0 text-muted-foreground" />
            <div className="space-y-2">
              <p className="text-lg font-semibold">خدمة واتساب متوقفة على السيرفر</p>
              <p className="text-sm text-muted-foreground">
                القناة مغلقة من إعدادات السيرفر نفسه، فلا يوجد ربط رقم ولا بوت ولا إشعارات حاليًا. لتفعيلها
                يجب أن يضبط فريق التشغيل المتغير{" "}
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs" dir="ltr">
                  WHATSAPP_ENABLED=true
                </code>{" "}
                ويشغّل خدمة واتساب ثم يعيد تشغيل الخادم.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      <ConnectionCard status={status} onStatus={setStatus} />
      <ControlsCard status={status} onConfig={handleConfig} />
      <Inbox handoffHours={status.config.handoffHours} />
    </div>
  );
}
