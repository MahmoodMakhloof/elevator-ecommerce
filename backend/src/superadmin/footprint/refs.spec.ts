import { readFileSync } from 'fs';
import { join } from 'path';
import { EVENT_CATALOGUE } from '../../analytics/event-catalogue';
import { EVENT_REFS, NEUTRAL_PROPS, NOTICE_REFS } from './events';
import { COUNT_AS, NOT_FOLLOWED, phoneForms } from './footprint';
import { CHAT, DELETE_REFS, DELETE_WITH, KEEP_AS_IS, PHONE, RELEASE_FROM, RELEASE_REFS } from './refs';
import { MODELS } from './schema';

const schema = readFileSync(join(__dirname, '../../../prisma/schema.prisma'), 'utf8');

interface Parsed {
  /** Scalar String columns, and the ones a relation already covers. */
  strings: string[];
  related: Set<string>;
  fks: Array<{ to: string; required: boolean; onDelete?: string }>;
}
const models = new Map<string, Parsed>();
for (const [, name, body] of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
  // The archive_* tables of removed features have no client and are read by nothing.
  if (/^\s*@@ignore\b/m.test(body)) continue;
  const parsed: Parsed = { strings: [], related: new Set(), fks: [] };
  for (const line of body.split('\n')) {
    const field = /^\s+(\w+)\s+(\w+)(\?|\[\])?/.exec(line);
    if (!field || /^\s*\/\//.test(line)) continue;
    const relation = /@relation\(.*?fields:\s*\[([^\]]+)\]/.exec(line);
    if (relation) {
      relation[1].split(',').forEach((c) => parsed.related.add(c.trim()));
      parsed.fks.push({ to: field[2], required: field[3] !== '?', onDelete: /onDelete:\s*(\w+)/.exec(line)?.[1] });
    } else if (field[2] === 'String') parsed.strings.push(field[1]);
  }
  models.set(name, parsed);
}

/** A column that names a person or a business. */
const NAMES_AN_ACCOUNT = /(user|customer|trader|supplier|provider|payer|uploader|referrer|assignee|admin|business)Id$|ById$/i;

describe('what a permanent delete must take with it', () => {
  it('reads the schema', () => {
    expect(models.size).toBeGreaterThan(150);
    expect(models.get('Tender')!.strings).toContain('customerId');
  });

  it('every column that names an account without a foreign key is in one of the three lists', () => {
    const unlisted: string[] = [];
    for (const [model, m] of models) {
      for (const column of m.strings) {
        if (!NAMES_AN_ACCOUNT.test(column) || m.related.has(column)) continue;
        const listed = DELETE_WITH[model]?.[column] || RELEASE_FROM[model]?.[column] || KEEP_AS_IS[`${model}.${column}`];
        if (!listed) unlisted.push(`${model}.${column}`);
      }
    }
    // A new table? Add its column to DELETE_WITH (it goes with the account), RELEASE_FROM (it stays) or KEEP_AS_IS (with the reason).
    expect(unlisted).toEqual([]);
  });

  it('lists only columns and models that exist', () => {
    const wrong: string[] = [];
    for (const r of [...DELETE_REFS, ...RELEASE_REFS]) {
      if (!models.get(r.model)?.strings.includes(r.column)) wrong.push(`${r.model}.${r.column}`);
      if (r.to !== PHONE && r.to !== CHAT && !MODELS.get(r.to)?.pk) wrong.push(`${r.model}.${r.column} -> ${r.to}`);
    }
    for (const key of Object.keys(KEEP_AS_IS)) {
      const [model, column] = key.split('.');
      if (!models.get(model)?.strings.includes(column)) wrong.push(key);
    }
    expect(wrong).toEqual([]);
  });

  it('lists a column once', () => {
    const both = [...DELETE_REFS, ...RELEASE_REFS].map((r) => `${r.model}.${r.column}`);
    expect(new Set(both).size).toBe(both.length);
    expect(both.filter((c) => KEEP_AS_IS[c])).toEqual([]);
  });

  it('can always empty a column it releases', () => {
    const required = RELEASE_REFS.filter((r) => !new RegExp(`^\\s+${r.column}\\s+String\\?`, 'm').test(new RegExp(`^model ${r.model} \\{[\\s\\S]*?^\\}`, 'm').exec(schema)![0]));
    expect(required).toEqual([]);
  });

  it('is never held back by a foreign key', () => {
    const blockers: string[] = [];
    for (const [model, m] of models) {
      for (const fk of m.fks) {
        const restricts = fk.onDelete ? /Restrict|NoAction/.test(fk.onDelete) : fk.required;
        if (DELETE_WITH[fk.to] && restricts) blockers.push(`${model} -> ${fk.to}`);
      }
    }
    expect(blockers).toEqual([]);
  });

  it('shows every deleted table in the preview', () => {
    expect(Object.keys(DELETE_WITH).filter((m) => !COUNT_AS[m])).toEqual([]);
  });

  it('skips a cascade only when nothing loose points below it', () => {
    const targets = new Set([...DELETE_REFS, ...RELEASE_REFS].map((r) => r.to));
    EVENT_REFS.forEach((r) => r.models.forEach((m) => targets.add(m)));
    Object.values(NOTICE_REFS).forEach((m) => targets.add(m));
    const below = (model: string, seen = new Set<string>()): Set<string> => {
      if (!seen.has(model)) {
        seen.add(model);
        MODELS.get(model)!.cascades.forEach((e) => below(e.model, seen));
      }
      return seen;
    };
    const hidden = [...NOT_FOLLOWED].flatMap((m) => [...below(m)].filter((x) => targets.has(x) || DELETE_WITH[x]).map((x) => `${m} hides ${x}`));
    expect(hidden).toEqual([]);
  });
});

describe('usage events of an account', () => {
  it('knows whose every id in the catalogue is', () => {
    const known = new Set([...EVENT_REFS.map((r) => r.prop), ...NEUTRAL_PROPS]);
    const unknown = Object.entries(EVENT_CATALOGUE).flatMap(([event, spec]) =>
      Object.entries(spec.props)
        .filter(([prop, p]) => p.type === 'id' && !known.has(prop))
        .map(([prop]) => `${event}.${prop}`),
    );
    expect(unknown).toEqual([]);
  });

  it('tells a price offer from a technician offer', () => {
    const offers = EVENT_REFS.filter((r) => r.prop === 'offerId');
    expect(offers.find((r) => r.models[0] === 'PartOffer')!.names).toContain('market.offer_sent');
    expect(offers.find((r) => r.models[0] === 'ServiceJobOffer')!.names).toContain('services.offer_sent');
  });

  it('reads an answer by its market', () => {
    expect(EVENT_REFS.filter((r) => r.prop === 'refId').map((r) => [r.market, r.models])).toEqual([
      ['OPEN', ['PartRequest']],
      ['USED', ['UsedListing']],
      ['SERVICES', ['ServiceJob', 'ServiceContactReveal']],
    ]);
  });
});

describe('phoneForms', () => {
  it('covers how the tables write one number', () => {
    const all = ['+201011110042', '201011110042', '01011110042'];
    for (const raw of [...all, '00201011110042', '+20 101 111 0042']) expect(phoneForms(raw).sort()).toEqual([...all].sort());
    expect(phoneForms('+966501234567')).toEqual(['+966501234567', '966501234567']);
  });

  it('ignores what is not a number', () => {
    for (const raw of [null, undefined, '', 'null', '123']) expect(phoneForms(raw)).toEqual([]);
  });
});
