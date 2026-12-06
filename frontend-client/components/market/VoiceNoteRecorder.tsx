"use client";

/**
 * Record a short voice note describing the part — what technicians already do
 * on WhatsApp. Up to 3 minutes; the parent uploads it on submit.
 *
 * v2 (T-Request): one card. Empty → a record button; recording → a stop
 * button with the running time; recorded → a 44px play button, a bar strip
 * that fills as it plays, the length, and delete. The bars are a fixed
 * pattern (aria-hidden), not a measured waveform.
 */
import { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, Square, Trash2 } from "lucide-react";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

const MAX_SECONDS = 180;
const BARS = [8, 14, 22, 12, 26, 30, 18, 10, 24, 28, 16, 8, 20, 30, 26, 14, 10, 22, 18, 12, 26, 20, 10, 16, 24, 12, 8, 14];

/** Pick a format the browser can record and the backend accepts. */
function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return undefined;
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function VoiceNoteRecorder({ value, onChange }: { value: Blob | null; onChange: (b: Blob | null) => void }) {
  const c = useV2();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  // Refused (by the user, a browser setting or a Permissions-Policy): retryable, unlike "unsupported".
  const [denied, setDenied] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const audio = useRef<HTMLAudioElement>(null);
  // Screen readers hear the start and the end, not a tick every second.
  const [announce, setAnnounce] = useState("");

  // Leaving the page mid-recording: stop the recorder (without delivering a
  // note to an unmounted form) and release the microphone.
  useEffect(
    () => () => {
      const rec = recorder.current;
      if (rec) {
        rec.ondataavailable = null;
        rec.onstop = null;
        if (rec.state !== "inactive") {
          try {
            rec.stop();
          } catch {
            /* already stopped */
          }
        }
      }
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    },
    [],
  );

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
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setUnsupported(true);
      return;
    }
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name === "NotAllowedError" || name === "SecurityError") setDenied(true);
      else setUnsupported(true);
      return;
    }
    setDenied(false);
    try {
      stream.current = media;
      const mimeType = pickMime();
      // 32 kbps Opus is plenty for speech: about 240 KB a minute.
      const rec = new MediaRecorder(media, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 });
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        media.getTracks().forEach((t) => t.stop());
        stream.current = null;
        onChange(new Blob(chunks.current, { type: rec.mimeType || "audio/webm" }));
      };
      recorder.current = rec;
      rec.start();
      setSeconds(0);
      setRecording(true);
      setAnnounce(c.market.voiceRecording);
    } catch {
      media.getTracks().forEach((t) => t.stop());
      stream.current = null;
      setUnsupported(true);
    }
  };

  const stop = () => {
    recorder.current?.stop();
    setDuration(seconds);
    setRecording(false);
    setAnnounce(c.market.voiceStopped(mmss(seconds)));
  };

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play();
    else a.pause();
  };

  const card = "flex min-h-[68px] items-center gap-3 rounded-lg bg-card p-3 shadow-1";
  const live = (
    <span role="status" className="sr-only">
      {announce}
    </span>
  );

  if (unsupported) {
    return <p className="m-0 text-[13px] text-muted-foreground">{c.market.voiceUnavailable}</p>;
  }

  if (denied) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 rounded-lg bg-card p-3 shadow-1">
        <p className="m-0 text-[13px] text-muted-foreground">{c.market.voiceDenied}</p>
        <button type="button" onClick={() => void start()} className="focus-ring press min-h-[44px] rounded-md px-3 text-[14px] font-semibold text-action-text">
          {c.market.voiceRetry}
        </button>
      </div>
    );
  }

  if (!value && !recording) {
    return (
      <>
      {live}
      <button type="button" onClick={() => void start()} className={cn(card, "focus-ring press w-full text-start")}>
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
          <Mic className="size-5" strokeWidth={1.75} />
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-[15px] font-semibold">{c.market.voiceRecord}</span>
          <span className="text-[13px] text-muted-foreground">{c.market.photoHintSub}</span>
        </span>
      </button>
      </>
    );
  }

  if (recording) {
    return (
      <>
      {live}
      <div className={card}>
        <button
          type="button"
          onClick={stop}
          aria-label={c.market.voiceStop}
          className="focus-ring press grid size-11 shrink-0 place-items-center rounded-full bg-destructive text-destructive-foreground"
        >
          <Square aria-hidden className="size-4 fill-current" strokeWidth={1.75} />
        </button>
        <span aria-hidden className="flex h-8 flex-1 items-center gap-1">
          {BARS.map((h, i) => (
            <span key={i} className={cn("flex-1 rounded-xs", i <= seconds % BARS.length ? "bg-destructive/70" : "bg-border-strong")} style={{ height: h }} />
          ))}
        </span>
        <span className="text-[13px] font-semibold text-muted-foreground tabular" dir="ltr">
          {mmss(seconds)}
        </span>
      </div>
      </>
    );
  }

  const filled = duration > 0 ? Math.round((progress / duration) * BARS.length) : 0;
  return (
    <>
    {live}
    <div className={card}>
      {url && (
        <audio
          ref={audio}
          src={url}
          preload="metadata"
          onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)}
          onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setProgress(0);
          }}
        />
      )}
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? c.market.voicePause : c.market.voicePlay}
        className="focus-ring press grid size-11 shrink-0 place-items-center rounded-full bg-action-soft text-action-text"
      >
        {playing ? <Pause aria-hidden className="size-[18px] fill-current" /> : <Play aria-hidden className="size-[18px] fill-current" />}
      </button>
      <span aria-hidden className="flex h-8 flex-1 items-center gap-1" dir="ltr">
        {BARS.map((h, i) => (
          <span key={i} className={cn("flex-1 rounded-xs transition-colors duration-200", i < filled ? "bg-action" : "bg-border-strong")} style={{ height: h }} />
        ))}
      </span>
      <span className="text-[13px] font-semibold text-muted-foreground tabular" dir="ltr">
        {mmss(playing ? progress : duration)}
      </span>
      <button
        type="button"
        onClick={() => onChange(null)}
        aria-label={c.market.voiceDelete}
        className="focus-ring grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Trash2 aria-hidden className="size-5" strokeWidth={1.75} />
      </button>
    </div>
    </>
  );
}
