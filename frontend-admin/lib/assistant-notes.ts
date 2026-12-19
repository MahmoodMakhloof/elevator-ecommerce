/**
 * «ما تعلّمه المساعد» admin API (backend/src/chat/learning/assistant-notes.controller.ts):
 * facts the assistant proposed (approve to put them in its prompt) and catalogue
 * searches that found nothing.
 */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});

export type NoteKind = "FACT" | "MISSED_SEARCH";
export type NoteStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface AssistantNote {
  id: string;
  kind: NoteKind;
  text: string;
  status: NoteStatus;
  hits: number;
  createdAt: string;
  updatedAt: string;
}

export interface NotesPage {
  items: AssistantNote[];
  total: number;
  page: number;
  limit: number;
}

export const STATUS_AR: Record<NoteStatus, string> = { PENDING: "بانتظار المراجعة", APPROVED: "معتمدة", REJECTED: "مرفوضة" };

export const assistantNotesApi = {
  list: (q: { kind: NoteKind; status?: NoteStatus; page?: number; limit?: number }) =>
    http.get<NotesPage>("/admin/assistant-notes", { params: q }).then((r) => r.data),
  create: (text: string) => http.post<AssistantNote>("/admin/assistant-notes", { text }).then((r) => r.data),
  update: (id: string, body: { status?: NoteStatus; text?: string }) =>
    http.patch<AssistantNote>(`/admin/assistant-notes/${id}`, body).then((r) => r.data),
};
