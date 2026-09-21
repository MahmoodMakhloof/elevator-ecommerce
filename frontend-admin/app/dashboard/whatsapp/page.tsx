"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, MessageCircle, PowerOff, RefreshCw } from "lucide-react";
import { apiClient, type WhatsAppConfig, type WhatsAppStatus } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
    <div>
      <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight md:text-4xl">
        <MessageCircle className="h-8 w-8 text-green-600" />
        واتساب
      </h1>
      <p className="mt-2 text-base text-muted-foreground md:text-lg">
        ربط رقم مونترا، والتحكم في البوت والإشعارات، والرد على محادثات العملاء والموردين.
      </p>
    </div>
  );

  if (loading) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="space-y-6">
        {header}
        <Card className="border-2">
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <p className="text-muted-foreground">{loadError ?? "تعذّر تحميل حالة واتساب"}</p>
            <Button
              variant="outline"
              onClick={() => {
                setLoading(true);
                void loadStatus(true);
              }}
            >
              <RefreshCw className="h-4 w-4" />
              إعادة المحاولة
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!status.enabled) {
    return (
      <div className="space-y-6">
        {header}
        <Card className="border-2 shadow-lg">
          <CardContent className="flex items-start gap-4 p-6">
            <PowerOff className="mt-1 h-6 w-6 shrink-0 text-muted-foreground" />
            <div className="space-y-2">
              <p className="text-lg font-semibold">خدمة واتساب متوقفة على السيرفر</p>
              <p className="text-sm text-muted-foreground">
                القناة مقفولة من إعدادات السيرفر نفسه، فمفيش ربط رقم ولا بوت ولا إشعارات دلوقتي. علشان
                تتفعّل، لازم فريق التشغيل يضبط المتغير{" "}
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs" dir="ltr">
                  WHATSAPP_ENABLED=true
                </code>{" "}
                ويشغّل خدمة واتساب ويعيد تشغيل الـ backend.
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
