/** Picture studio API (backend/src/image-studio): own axios instance, same pattern as lib/metrics.ts. */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  withCredentials: true,
  headers: { "X-Montra-App": "admin" },
});

export type PictureKind = "ITEM" | "CATEGORY";
/** STUDIO: photographed again. CUTOUT: the same photo without its background. */
export type PictureMode = "STUDIO" | "CUTOUT";

export interface StudioStatus {
  ready: boolean;
  model: string | null;
  estimatedCostUsd: number;
  leftToday: number;
  /** Other products with the same main picture. */
  sharedWith: number;
}

export interface PictureJob {
  status: "RUNNING" | "DONE" | "FAILED";
  step: "DRAWING" | "CUTTING";
  costUsd: number;
  picture: { mime: string; base64: string } | null;
  error: string | null;
  detail: string | null;
}

const POLL_MS = 1_500;
const GIVE_UP_MS = 5 * 60_000;

export const pictureStudio = {
  status: (kind: PictureKind, id: string) =>
    http.get<StudioStatus>("/admin/image-studio/status", { params: { kind, id } }).then((r) => r.data),

  start: (body: { kind: PictureKind; id: string; mode: PictureMode; referenceUrl?: string; note?: string }) =>
    http.post<{ jobId: string }>("/admin/image-studio/jobs", body).then((r) => r.data.jobId),

  /** Asks until the picture is there or failed. `onStep` follows the work; `signal` stops asking. */
  async wait(jobId: string, onStep: (step: PictureJob["step"]) => void, signal: AbortSignal): Promise<PictureJob> {
    const end = Date.now() + GIVE_UP_MS;
    let misses = 0;
    for (;;) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      signal.throwIfAborted();
      try {
        const job = (await http.get<PictureJob>(`/admin/image-studio/jobs/${jobId}`, { signal })).data;
        misses = 0;
        if (job.status !== "RUNNING") return job;
        onStep(job.step);
      } catch (e) {
        // One dropped request does not lose a picture that is being made; an answer from the server does.
        if (signal.aborted || axios.isAxiosError(e) && e.response || ++misses > 4) throw e;
      }
      if (Date.now() > end) return { status: "FAILED", step: "DRAWING", costUsd: 0, picture: null, error: "استغرق توليد الصورة وقتًا أطول من المعتاد. أعد المحاولة.", detail: null };
    }
  },

  save(target: { kind: PictureKind; id: string; keepOld?: boolean; applyToSame?: boolean }, files: { file: File; clean: File }) {
    const form = new FormData();
    form.append("kind", target.kind);
    form.append("id", target.id);
    form.append("keepOld", String(!!target.keepOld));
    form.append("applyToSame", String(!!target.applyToSame));
    form.append("file", files.file);
    form.append("clean", files.clean);
    return http
      .post<{ url: string; pictures: string[]; updated: number }>("/admin/image-studio/pictures", form)
      .then((r) => r.data);
  },
};
