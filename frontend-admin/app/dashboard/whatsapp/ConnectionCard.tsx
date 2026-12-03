"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Link2, Loader2, LogOut, QrCode, ShieldCheck, Smartphone } from "lucide-react";
import { apiClient, type WhatsAppStatus } from "@/lib/api/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { SESSION_STATUS, formatPhone, usePolling, errorMessage } from "./whatsapp-utils";

interface Props {
  status: WhatsAppStatus;
  onStatus: (status: WhatsAppStatus) => void;
}

export function ConnectionCard({ status, onStatus }: Props) {
  const session = status.session;
  const [qr, setQr] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const waitingForScan = session.status === "SCAN_QR_CODE";
  const linking = waitingForScan || session.status === "STARTING";

  const loadQr = useCallback(async () => {
    try {
      const res = await apiClient.getWhatsAppQr();
      setQr(`data:${res.mimetype || "image/png"};base64,${res.data}`);
    } catch {
      // 409 means the session moved on (scanned or restarted); the status
      // poll picks that up, so the stale code is just dropped.
      setQr(null);
    }
  }, []);

  // Fetch the code as soon as the session starts waiting for a scan, and
  // drop it the moment the session leaves that state.
  useEffect(() => {
    if (!waitingForScan) {
      setQr(null);
      return;
    }
    void loadQr();
  }, [waitingForScan, loadQr]);

  // WhatsApp rotates the code every ~20s, so keep both the code and the
  // status fresh while linking is in progress.
  usePolling(
    async () => {
      try {
        const next = await apiClient.getWhatsAppStatus();
        onStatus(next);
        if (next.session.status === "SCAN_QR_CODE") void loadQr();
        if (next.session.status === "WORKING") toast.success("تم ربط رقم واتساب بنجاح");
      } catch {
        // Transient; the next tick retries.
      }
    },
    3000,
    linking,
  );

  const handleConnect = async () => {
    setConnecting(true);
    try {
      onStatus(await apiClient.connectWhatsApp());
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر بدء ربط الرقم"));
    } finally {
      setConnecting(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      onStatus(await apiClient.logoutWhatsApp());
      toast.success(waitingForScan ? "تم إلغاء الربط" : "تم تسجيل الخروج من واتساب");
    } catch (error) {
      toast.error(errorMessage(error, "تعذّر تسجيل الخروج"));
    } finally {
      setLoggingOut(false);
      setConfirmLogout(false);
    }
  };

  const badge = SESSION_STATUS[session.status] ?? SESSION_STATUS.UNKNOWN;
  const phone = formatPhone(session.me?.phone ?? session.me?.id?.replace(/@.*$/, ""));
  const canConnect = !linking && session.status !== "WORKING";

  return (
    <Card className="border-2 shadow-lg">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Smartphone className="h-5 w-5" />
            ربط رقم واتساب
          </CardTitle>
          <CardDescription>
            الرقم المربوط هو الذي يرد على العملاء ويرسل إشعارات الموردين.
          </CardDescription>
        </div>
        <Badge variant="outline" className={cn("px-3 py-1 text-sm", badge.className)}>
          {linking && <Loader2 className="animate-spin" />}
          {badge.label}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-5">
        {session.status === "WORKING" && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-muted/40 p-4">
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">الرقم المربوط</p>
              <p className="text-lg font-semibold" dir="ltr">
                {phone ?? "—"}
              </p>
              {session.me?.pushName && (
                <p className="text-sm text-muted-foreground">باسم: {session.me.pushName}</p>
              )}
            </div>
            <Button variant="outline" onClick={() => setConfirmLogout(true)} disabled={loggingOut}>
              {loggingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
              تسجيل الخروج
            </Button>
          </div>
        )}

        {canConnect && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-dashed p-4">
            <p className="text-sm text-muted-foreground">
              {session.status === "FAILED"
                ? "فشل الاتصال بواتساب. جرّب ربط الرقم مرة أخرى."
                : "لا يوجد رقم مربوط حاليًا. اربط رقمًا ليعمل البوت والإشعارات."}
            </p>
            <Button onClick={handleConnect} disabled={connecting}>
              {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              ربط الرقم
            </Button>
          </div>
        )}

        {linking && (
          <div className="grid items-center gap-6 rounded-lg border p-4 md:grid-cols-[auto_1fr]">
            <div
              className={cn(
                "flex h-64 w-64 items-center justify-center justify-self-center rounded-lg border border-border p-2",
                // The code must sit on white to scan in dark mode; the loading text stays on the card.
                qr ? "bg-qr-surface" : "bg-card",
              )}
            >
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element -- base64 data URL, nothing for next/image to optimise
                <img src={qr} alt="كود QR لربط واتساب" className="h-full w-full object-contain" />
              ) : (
                <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  {session.status === "STARTING" ? "جارٍ تجهيز الكود…" : "جارٍ تحميل الكود…"}
                </div>
              )}
            </div>
            <div className="space-y-3">
              <p className="flex items-center gap-2 font-semibold">
                <QrCode className="h-5 w-5" />
                امسح الكود من هاتف الرقم الذي تريد ربطه
              </p>
              <ol className="list-decimal space-y-1 ps-5 text-sm text-muted-foreground">
                <li>افتح واتساب على الهاتف.</li>
                <li>ادخل إلى «الإعدادات» ثم «الأجهزة المرتبطة».</li>
                <li>اضغط «ربط جهاز» ووجّه الكاميرا للكود.</li>
              </ol>
              <p className="text-xs text-muted-foreground">
                يتجدد الكود تلقائيًا كل فترة، وتتحدث الصفحة وحدها عند اكتمال الربط.
              </p>
              <Button variant="ghost" size="sm" onClick={handleLogout} disabled={loggingOut}>
                {loggingOut && <Loader2 className="h-4 w-4 animate-spin" />}
                إلغاء الربط
              </Button>
            </div>
          </div>
        )}

        <div className="flex gap-3 rounded-lg border border-warning/30 bg-warning-soft p-4 text-sm text-foreground">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <ul className="list-disc space-y-1 ps-4">
            <li>استخدم رقمًا مخصّصًا لهذه الخدمة، وليس الرقم الأساسي للشركة.</li>
            <li>خلّي الموبايل متصل بالإنترنت ومشحون طول الوقت.</li>
            <li>لا تبدأ مونترا رسالة مع شخص غريب أبدًا؛ فهي ترد فقط على من تواصل معنا، وترسل الإشعارات إلى الموردين الذين فعّلوها بأنفسهم.</li>
          </ul>
        </div>
      </CardContent>

      <AlertDialog open={confirmLogout} onOpenChange={setConfirmLogout}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>تسجيل الخروج من واتساب؟</AlertDialogTitle>
            <AlertDialogDescription>
              سيتوقف البوت عن الرد وستتوقف إشعارات الموردين حتى تربط الرقم مرة أخرى بمسح كود جديد. المحادثات
              القديمة ستبقى محفوظة.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleLogout}>تسجيل الخروج</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
