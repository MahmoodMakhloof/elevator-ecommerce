/**
 * «لوحة القنوات»: one card per channel with one button that moves it between the simple, direct,
 * no-profit state (OPEN) and the managed, paid state (CLOSED). Backend:
 * backend/src/monetization/channel-presets.ts and GET/POST /admin/monetization/channels
 * (docs/MONEY.md, one-button close).
 */
import { apiClient } from "@/lib/api/client";
import type { RegistryDefinition } from "@/lib/settings/registry-view";

export type ChannelState = "OPEN" | "CLOSED" | "PARTIAL";

export interface ChannelField {
  key: string;
  labelAr: string;
  labelEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  type: string;
  min: number | null;
  max: number | null;
  options: Array<{ value: string; labelAr: string; labelEn: string }> | null;
  defaultValue: string | null;
  adminHref: string | null;
  profitSwitch: boolean;
}

export interface ChannelSwitchRow extends ChannelField {
  current: string;
  open: string;
  closed: string;
  closedFromConfig: string | null;
  atOpen: boolean;
  atClosed: boolean;
}

export interface ChannelConfigRow extends ChannelField {
  value: string;
}

export interface ChannelProblem {
  code: string;
  severity: "BLOCK" | "WARN";
  messageAr: string;
  messageEn: string;
}

export interface ChannelCloseCheck {
  ready: boolean;
  writes: Array<{ key: string; value: string }>;
  problems: ChannelProblem[];
  warnings: ChannelProblem[];
  confirmationRequired: boolean;
  /** The phrases the admin must type (one per switch opening before its date or with unmet gates). */
  phrases: string[];
  confirmation: { message: string; missing: Array<{ id: string; phrase: string; unmetAr: string[]; unmetEn: string[] }> } | null;
}

export interface ChannelRow {
  channel: string;
  labelAr: string;
  labelEn: string;
  state: ChannelState;
  switches: ChannelSwitchRow[];
  config: ChannelConfigRow[];
  /** Null when the channel is already CLOSED (nothing to check). */
  closeCheck: ChannelCloseCheck | null;
}

export interface ChannelsPanel {
  channels: ChannelRow[];
  withoutPaidMode: Array<{ channel: string; labelAr: string; labelEn: string }>;
}

export const channelsApi = {
  list: (): Promise<ChannelsPanel> => apiClient.get("/admin/monetization/channels"),
  close: (channel: string, body: { dryRun?: boolean; confirmOpen?: string[] } = {}) =>
    apiClient.post(`/admin/monetization/channels/${encodeURIComponent(channel)}/close`, body),
  open: (channel: string) => apiClient.post(`/admin/monetization/channels/${encodeURIComponent(channel)}/open`, {}),
};

/** A field as the unified settings row component expects it. */
export function toDefinition(f: ChannelField): RegistryDefinition {
  return {
    key: f.key,
    tab: null,
    domain: "",
    type: f.type,
    label: f.labelAr,
    description: f.descriptionAr,
    labelEn: f.labelEn,
    descriptionEn: f.descriptionEn,
    placeholder: null,
    min: f.min,
    max: f.max,
    defaultValue: f.defaultValue ?? undefined,
    options: f.options,
    profitSwitch: f.profitSwitch,
    adminHref: f.adminHref,
  };
}

export const STATE_LABELS: Record<ChannelState, string> = {
  OPEN: "مفتوحة (مباشرة وبدون ربح)",
  CLOSED: "مقفولة (مُدارة ومدفوعة)",
  PARTIAL: "جزئية (بعض المفاتيح فقط)",
};

/** The blocking problems (they disable the close button); warnings only inform. */
export function blockingProblems(check: ChannelCloseCheck | null): ChannelProblem[] {
  return (check?.problems ?? []).filter((p) => p.severity === "BLOCK");
}

/** The typed phrases a failed close asks for (409 MONETIZATION_CONFIRMATION_REQUIRED). */
export function phrasesFromError(error: unknown): Array<{ phrase: string; unmetAr: string[] }> | null {
  const data = (error as { response?: { data?: { code?: string; missing?: Array<{ phrase: string; unmetAr: string[] }> } } } | null)?.response?.data;
  return data?.code === "MONETIZATION_CONFIRMATION_REQUIRED" && Array.isArray(data.missing) ? data.missing : null;
}
