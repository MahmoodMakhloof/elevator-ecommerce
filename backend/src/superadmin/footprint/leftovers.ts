import { Prisma } from '@prisma/client';
import { PurgeTx } from '../purge.types';
import { EVENT_REFS, NOTICE_REFS } from './events';
import { Footprint, Ids, Recount, chunks, collectFootprint, column } from './footprint';
import { CHAT, DELETE_REFS, PHONE, RELEASE_REFS } from './refs';
import { modelInfo } from './schema';

/**
 * What earlier permanent deletes left behind: rows, usage events, notices and
 * files that name an account (or a request, job, tender, listing… of one)
 * that no longer exists.
 *
 * Nothing in the app removes those parents one by one — requests are closed,
 * listings are marked removed, accounts are anonymized — so an id that nothing
 * has any more always comes from a permanent delete.
 */
export async function findLeftovers(tx: PurgeTx): Promise<Footprint> {
  const footprint = await collectFootprint(tx, { missing: await missingIds(tx), phones: await deletedPhones(tx) });
  return { ...footprint, recount: merge(footprint.recount, await driftedCounters(tx)) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const name = (n: string) => Prisma.raw(`\`${n}\``);

async function missingIds(tx: PurgeTx): Promise<Record<string, string[]>> {
  const named: Ids = new Map();
  const note = (model: string, ids: string[]) => {
    const set = named.get(model) ?? new Set<string>();
    for (const id of ids) if (UUID.test(id)) set.add(id);
    named.set(model, set);
  };

  for (const r of [...DELETE_REFS, ...RELEASE_REFS]) {
    if (r.to === PHONE || r.to === CHAT) continue;
    note(r.to, await column(tx, Prisma.sql`SELECT DISTINCT ${name(r.column)} AS v FROM ${name(modelInfo(r.model).table)} WHERE ${name(r.column)} IS NOT NULL`));
  }
  note('User', await column(tx, Prisma.sql`SELECT DISTINCT userId AS v FROM analytics_events WHERE userId IS NOT NULL`));
  note('User', await column(tx, Prisma.sql`SELECT DISTINCT uploaderId AS v FROM uploaded_assets WHERE deletedAt IS NULL AND kind IN ('VERIFICATION_DOC', 'AUDIO')`));
  for (const [key, model] of Object.entries(NOTICE_REFS)) {
    note(model, await column(tx, Prisma.sql`SELECT DISTINCT JSON_UNQUOTE(JSON_EXTRACT(metadata, ${`$.${key}`})) AS v FROM notifications WHERE metadata IS NOT NULL`));
  }

  const missing: Record<string, string[]> = {};
  const push = (model: string, ids: string[]) => {
    if (ids.length) missing[model] = [...new Set([...(missing[model] ?? []), ...ids])];
  };
  for (const [model, ids] of named) push(model, await absent(tx, model, ids));
  for (const ref of EVENT_REFS) {
    const market = ref.market ? Prisma.sql`AND JSON_UNQUOTE(JSON_EXTRACT(props, '$.market')) = ${ref.market}` : Prisma.empty;
    let ids = (
      await column(tx, Prisma.sql`SELECT DISTINCT JSON_UNQUOTE(JSON_EXTRACT(props, ${`$.${ref.prop}`})) AS v FROM analytics_events WHERE name IN (${Prisma.join(ref.names)}) ${market}`)
    ).filter((id) => UUID.test(id));
    // An answer about a technician names a job or a contact: it is a leftover only when it is neither.
    for (const model of ref.models) ids = await absent(tx, model, ids);
    push(ref.models[0], ids);
  }
  return missing;
}

/** Of `ids`, the ones no row of `model` has. */
async function absent(tx: PurgeTx, model: string, ids: Iterable<string>): Promise<string[]> {
  const { table, pk } = modelInfo(model);
  const out: string[] = [];
  for (const part of chunks(ids)) {
    const there = new Set(await column(tx, Prisma.sql`SELECT ${name(pk)} AS v FROM ${name(table)} WHERE ${name(pk)} IN (${Prisma.join(part)})`));
    out.push(...part.filter((id) => !there.has(id)));
  }
  return out;
}

/** The numbers of deleted accounts, from the archive each delete kept. */
async function deletedPhones(tx: PurgeTx): Promise<string[]> {
  const paths = ['user', 'owner.user', 'traderProfile'].flatMap((who) => ['loginPhone', 'phone', 'whatsappPhone'].map((c) => `$.${who}.${c}`));
  const out = new Set<string>();
  for (const path of paths) {
    const phones = await column(tx, Prisma.sql`SELECT DISTINCT JSON_UNQUOTE(JSON_EXTRACT(snapshot, ${path})) AS v FROM purge_audits WHERE mode = 'PURGE' AND snapshot IS NOT NULL`);
    phones.forEach((p) => out.add(p));
  }
  return [...out];
}

/** Stored averages and counters higher than the rows behind them: a deleted account's review, offer or contact is still in them. */
async function driftedCounters(tx: PurgeTx): Promise<Recount> {
  const [traders, providers, sellers, requests, jobs, listings] = [
    await column(tx, Prisma.sql`SELECT t.id AS v FROM trader_profiles t WHERE t.ratingCount > (SELECT COUNT(*) FROM reviews r WHERE r.traderId = t.id)`),
    await column(tx, Prisma.sql`SELECT p.id AS v FROM service_provider_profiles p WHERE p.ratingCount > (SELECT COUNT(*) FROM service_provider_reviews r WHERE r.providerId = p.id)`),
    await column(tx, Prisma.sql`SELECT s.userId AS v FROM used_sellers s WHERE s.ratingCount > (SELECT COUNT(*) FROM used_seller_reviews r WHERE r.sellerUserId = s.userId)`),
    await column(tx, Prisma.sql`SELECT q.id AS v FROM part_requests q WHERE q.offersCount > (SELECT COUNT(*) FROM part_offers o WHERE o.requestId = q.id)`),
    await column(tx, Prisma.sql`SELECT j.id AS v FROM service_jobs j WHERE j.offersCount > (SELECT COUNT(*) FROM service_job_offers o WHERE o.jobId = j.id)`),
    await column(tx, Prisma.sql`SELECT l.id AS v FROM used_listings l WHERE l.revealsCount > (SELECT COUNT(*) FROM used_contact_reveals c WHERE c.listingId = l.id)
      OR l.favoritesCount > (SELECT COUNT(*) FROM used_favorites f WHERE f.listingId = l.id)`),
  ];
  return { traders, providers, sellers, requests, jobs, listings };
}

function merge(a: Recount, b: Recount): Recount {
  const both = (key: keyof Recount) => [...new Set([...a[key], ...b[key]])];
  return { traders: both('traders'), providers: both('providers'), sellers: both('sellers'), requests: both('requests'), jobs: both('jobs'), listings: both('listings') };
}
