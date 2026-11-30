/**
 * Hand-over from the free BOM tool to the tenders module's form
 * (docs/BOM_TOOL.md, "Tender hand-over").
 *
 * - `/tender/new?fromProject=<projectId>`: the tender form calls
 *   `projectsApi.tenderPrefill(projectId)` (POST /projects/:id/tender-prefill)
 *   and pre-fills title, description, services (['SUPPLY']), optional lines
 *   and the BOM sheet attachment.
 * - `/tender/new?fromDraft=<token>`: a pre-fill kept in memory by
 *   `stashTenderDraft` (read once with `takeTenderDraft`) — for flows that have
 *   lines but no saved project.
 *
 * Built as template strings: the route belongs to the tenders module.
 */

import type { Href } from 'expo-router';
import type { projectsApi } from '@montra/core';

const TENDER_NEW_PATH = '/tender/new';

export function tenderFromProjectHref(projectId: string): Href {
  return `${TENDER_NEW_PATH}?fromProject=${encodeURIComponent(projectId)}` as Href;
}

const drafts = new Map<string, projectsApi.TenderPrefill>();

export function stashTenderDraft(prefill: projectsApi.TenderPrefill): Href {
  const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  drafts.set(token, prefill);
  return `${TENDER_NEW_PATH}?fromDraft=${encodeURIComponent(token)}` as Href;
}

/** For the tender form: the stashed pre-fill (removed once read), or null. */
export function takeTenderDraft(token: string | null | undefined): projectsApi.TenderPrefill | null {
  if (!token) return null;
  const prefill = drafts.get(token) ?? null;
  drafts.delete(token);
  return prefill;
}
