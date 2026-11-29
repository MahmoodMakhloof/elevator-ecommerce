"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMarket } from "./shared";

const MAX_SECONDS = 180;

/** Pick a format the browser can record and the backend accepts. */
function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return undefined;
}

/**
 * Record a short voice note describing the part — what technicians already do
 * on WhatsApp. Up to 3 minutes; the parent uploads it on submit.
 */
export function VoiceNoteRecorder({ value, onChange }: { value: Blob | null; onChange: (b: Blob | null) => void }) {
  const { L } = useMarket();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  useEffect(() => {
    if (!value) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(value);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [value]);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  useEffect(() => {
    if (recording && seconds >= MAX_SECONDS) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, recording]);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickMime();
      // 32 kbps Opus is plenty for speech: about 240 KB a minute.
      const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 });
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        onChange(new Blob(chunks.current, { type: rec.mimeType || "audio/webm" }));
      };
      recorder.current = rec;
      rec.start();
      setSeconds(0);
      setRecording(true);
    } catch {
      setUnsupported(true);
    }
  };

  const stop = () => {
    recorder.current?.stop();
    setRecording(false);
  };

  if (unsupported) {
    return <p className="text-xs text-muted-foreground">{L("لا يمكن الوصول للميكروفون على هذا الجهاز.", "Microphone not available on this device.")}</p>;
  }

  const mmss = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div className="flex flex-wrap items-center gap-3">
      {!value && !recording && (
        <Button type="button" variant="outline" onClick={() => void start()}>
          <Mic />
          {L("سجّل رسالة صوتية", "Record a voice note")}
        </Button>
      )}
      {recording && (
        <Button type="button" variant="destructive" onClick={stop}>
          <Square />
          {L("إيقاف", "Stop")} · <span dir="ltr">{mmss}</span>
        </Button>
      )}
      {value && url && (
        <>
          <audio controls src={url} className="h-10 max-w-full" />
          <Button type="button" variant="ghost" size="icon" aria-label={L("حذف التسجيل", "Delete recording")} onClick={() => onChange(null)}>
            <Trash2 />
          </Button>
        </>
      )}
    </div>
  );
}
