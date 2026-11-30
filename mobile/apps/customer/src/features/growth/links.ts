/**
 * Public-safe share links (growth).
 * - A request: `${webUrl}/market/r/<id>` — the storefront shows a teaser only
 *   (reference, category, country, offer count; backend
 *   growth/public-request.view.ts). The owner and traders open the details;
 *   the app does not claim this link (non-owners need the web teaser).
 * - «ادعُ تاجرًا»: the web partner application `${webUrl}/join?ref=<userId>`
 *   (the join page / partner-applications endpoint records the referrer).
 */

import { config } from '@montra/core';

const base = () => config.webUrl.replace(/\/+$/, '');

export function requestShareUrl(requestId: string): string {
  return `${base()}/market/r/${encodeURIComponent(requestId)}`;
}

export function inviteTraderUrl(userId: string | null | undefined): string {
  return userId ? `${base()}/join?ref=${encodeURIComponent(userId)}` : `${base()}/join`;
}
