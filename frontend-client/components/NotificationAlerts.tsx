"use client";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useInMontraApp } from "@/lib/studio/app-bridge";

type Notice = { id: string; title: string; message: string };
export function NotificationAlerts() {
  // Inside the Montra app (Cabin Studio WebView) the app shows notifications
  // natively, and the page's studio-scoped session cannot read them (401):
  // polling there only produced errors every 15 seconds.
  const inApp = useInMontraApp();
  const signedInUserId = useAuthStore((state) => state.user?.id);
  const userId = inApp ? undefined : signedInUserId;
  const [alerts, setAlerts] = useState<Notice[]>([]);
  const [alertUserId, setAlertUserId] = useState<string>();
  useEffect(() => {
    setAlerts([]);
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let initialized = false;
    const seen = new Set<string>();
    let timer: ReturnType<typeof setTimeout>;
    let audio: AudioContext | undefined;
    const unlock = () => {
      if (!audio) audio = new AudioContext();
      void audio.resume().catch(() => {});
    };
    document.addEventListener("pointerdown", unlock);
    const poll = async () => {
      try {
        const response = await apiClient.getNotifications(true);
        if (stopped) return;
        const notices: Notice[] = Array.isArray(response)
          ? response
          : (response.notifications ?? []);
        const fresh = notices.filter((notice) => !seen.has(notice.id));
        notices.forEach((notice) => seen.add(notice.id));
        if (initialized && fresh.length) {
          setAlertUserId(userId);
          setAlerts((current) => [...fresh, ...current].slice(0, 5));
          if (audio?.state === "running") {
            const tone = audio.createOscillator();
            const gain = audio.createGain();
            tone.connect(gain);
            gain.connect(audio.destination);
            tone.frequency.value = 880;
            gain.gain.setValueAtTime(0.12, audio.currentTime);
            gain.gain.exponentialRampToValueAtTime(
              0.001,
              audio.currentTime + 0.4,
            );
            tone.start();
            tone.stop(audio.currentTime + 0.4);
          }
        }
        initialized = true;
      } catch {
        /* retry without disrupting the user's session */
      } finally {
        if (!stopped) timer = setTimeout(poll, 15000);
      }
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("pointerdown", unlock);
      if (audio) void audio.close();
    };
  }, [userId]);
  if (!userId) return null;
  return (
    <div
      // Stacked above the chat launcher and the WhatsApp button on the
      // inline-START side. The inline END bottom corner is left free because
      // that is where data tables (the project BOM) put their row action buttons.
      className="fixed bottom-44 start-6 z-40 w-80 max-w-[calc(100vw-3rem)] space-y-2"
      dir="rtl"
    >
      <div aria-live="polite" className="space-y-2">
        {(alertUserId === userId ? alerts : []).map((notice) => (
          <div
            key={notice.id}
            className="rounded-lg border bg-background p-4 shadow-lg"
          >
            <div className="flex items-start justify-between gap-2">
              <strong className="text-sm">{notice.title}</strong>
              <button
                type="button"
                aria-label="إغلاق الإشعار"
                onClick={() =>
                  setAlerts((current) =>
                    current.filter((item) => item.id !== notice.id),
                  )
                }
              >
                ×
              </button>
            </div>
            <p className="mt-1 text-sm">{notice.message}</p>
            <button
              type="button"
              className="mt-2 text-xs underline"
              onClick={async () => {
                try {
                  await apiClient.markNotificationAsRead(notice.id);
                  setAlerts((current) =>
                    current.filter((item) => item.id !== notice.id),
                  );
                } catch {}
              }}
            >
              تمت القراءة
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
