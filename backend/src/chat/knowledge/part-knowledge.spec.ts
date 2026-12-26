import { MAINTENANCE_GUIDES } from './maintenance-guides.generated';
import {
  PART_CATEGORY_NAMES_AR,
  PART_CATEGORY_ROOTS,
  PART_KNOWLEDGE,
  PART_KNOWLEDGE_INDEX,
  PartKnowledgeEntry,
  findPartKnowledge,
  normalizePartName,
} from './part-knowledge';

const textFields = (e: PartKnowledgeEntry) => [
  e.nameAr,
  ...e.aliases,
  e.whatItDoes,
  ...e.keySpecs,
  ...e.askBeforeRecommending,
  ...e.commonFailures,
];

describe('part-knowledge encyclopedia', () => {
  it('has about 45 entries', () => {
    expect(PART_KNOWLEDGE.length).toBeGreaterThanOrEqual(40);
    expect(PART_KNOWLEDGE.length).toBeLessThanOrEqual(52);
  });

  it('uses the seven places of the catalogue, each at least once', () => {
    expect(PART_CATEGORY_ROOTS).toHaveLength(7);
    expect(Object.keys(PART_CATEGORY_NAMES_AR)).toEqual([...PART_CATEGORY_ROOTS]);
    for (const e of PART_KNOWLEDGE) expect(PART_CATEGORY_ROOTS).toContain(e.category);
    for (const root of PART_CATEGORY_ROOTS) {
      expect(PART_KNOWLEDGE.some((e) => e.category === root)).toBe(true);
    }
  });

  it.each(PART_KNOWLEDGE.map((e) => [e.key, e] as const))('%s is well formed', (_key, e) => {
    expect(e.key).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect(e.nameAr).toMatch(/[\u0600-\u06FF]/);
    expect(e.aliases.length).toBeGreaterThanOrEqual(1);
    expect(e.aliases.length).toBeLessThanOrEqual(4);
    expect(e.keySpecs.length).toBeGreaterThanOrEqual(2);
    expect(e.keySpecs.length).toBeLessThanOrEqual(6);
    expect(e.askBeforeRecommending.length).toBeGreaterThanOrEqual(2);
    expect(e.askBeforeRecommending.length).toBeLessThanOrEqual(5);
    expect(e.commonFailures.length).toBeGreaterThanOrEqual(1);
    expect(e.commonFailures.length).toBeLessThanOrEqual(5);
    expect(e.whatItDoes.length).toBeGreaterThanOrEqual(20);
    expect(e.whatItDoes.length).toBeLessThanOrEqual(400);
    for (const t of textFields(e)) {
      expect(t).toBe(t.trim());
      expect(t.length).toBeGreaterThan(0);
    }
  });

  it('keys, names and aliases are unique across entries', () => {
    const owner = new Map<string, string>();
    for (const e of PART_KNOWLEDGE) {
      for (const n of [e.key, e.nameAr, ...e.aliases]) {
        const k = normalizePartName(n);
        const prev = owner.get(k);
        if (prev && prev !== e.key) throw new Error(`"${n}" is used by both ${prev} and ${e.key}`);
        owner.set(k, e.key);
      }
    }
  });

  it('routes hazardous-access questions through the maintenance technician', () => {
    const hazardous = [
      'contactor', 'relay', 'overload-relay', 'transformer', 'rectifier-bridge', 'phase-monitor',
      'control-card', 'circuit-breaker', 'machine-brake', 'overspeed-governor', 'traction-sheave',
      'steel-wire-rope', 'safety-gear', 'buffer', 'limit-switch', 'magnetic-switch', 'guide-shoe',
      'rail-bracket', 'guide-rail', 'landing-door-lock', 'door-cam',
    ];
    for (const key of hazardous) {
      const e = PART_KNOWLEDGE.find((x) => x.key === key);
      expect(e).toBeDefined();
      for (const q of e!.askBeforeRecommending) expect({ key, q, tech: q.includes('فني') }).toEqual({ key, q, tech: true });
    }
  });

  it('tells the user not to move the car after the safety gear trips', () => {
    for (const key of ['safety-gear', 'overspeed-governor']) {
      expect(PART_KNOWLEDGE.find((x) => x.key === key)!.whatItDoes).toContain('ماتحركش الكابينة');
    }
  });

  it('article-stripped names do not collide across entries', () => {
    const owner = new Map<string, string>();
    for (const e of PART_KNOWLEDGE) {
      for (const n of [e.key, e.nameAr, ...e.aliases]) {
        const k = normalizePartName(n).split(' ').map((w) => (w.startsWith('ال') && w.length > 3 ? w.slice(2) : w)).join(' ');
        const prev = owner.get(k);
        if (prev && prev !== e.key) throw new Error(`"${n}" collides with ${prev} after stripping ال (${e.key})`);
        owner.set(k, e.key);
      }
    }
  });

  it('only links guides that exist', () => {
    const slugs = new Set(MAINTENANCE_GUIDES.map((g) => g.slug));
    for (const e of PART_KNOWLEDGE) {
      for (const s of e.guideSlugs) expect({ key: e.key, slug: s, exists: slugs.has(s) }).toEqual({ key: e.key, slug: s, exists: true });
    }
  });

  it('contains no digits at all — no prices, model codes or setting values', () => {
    for (const e of PART_KNOWLEDGE) {
      for (const t of textFields(e)) expect({ key: e.key, t, digit: /[0-9٠-٩۰-۹]/.test(t) }).toEqual({ key: e.key, t, digit: false });
    }
  });

  it('never mentions money', () => {
    for (const e of PART_KNOWLEDGE) {
      for (const t of textFields(e)) expect(t).not.toMatch(/ج\.م|جنيه|EGP|\$/);
    }
  });

  it('resolves every key, name and alias back to its own entry', () => {
    for (const e of PART_KNOWLEDGE) {
      for (const n of [e.key, e.nameAr, ...e.aliases]) expect(findPartKnowledge(n)?.key).toBe(e.key);
    }
  });

  it('tolerates hamza, ta marbuta, a missing ال, separators and case', () => {
    expect(findPartKnowledge('الاوفرلود')?.key).toBe('overload-relay');
    expect(findPartKnowledge('كامه')?.key).toBe('door-cam');
    expect(findPartKnowledge('  Door Operator ')?.key).toBe('door-operator');
    expect(findPartKnowledge('door_operator')?.key).toBe('door-operator');
    expect(findPartKnowledge('كونتاكتور')?.key).toBe('contactor');
  });

  it('returns null for unknown or non-string input', () => {
    expect(findPartKnowledge('غسالة')).toBeNull();
    expect(findPartKnowledge('')).toBeNull();
    expect(findPartKnowledge(undefined)).toBeNull();
    expect(findPartKnowledge({ key: 'contactor' })).toBeNull();
  });

  it('builds a compact one-line-per-entry prompt index', () => {
    const lines = PART_KNOWLEDGE_INDEX.split('\n');
    expect(lines).toHaveLength(PART_KNOWLEDGE.length + 1);
    expect(lines[0]).toContain('get_part_knowledge');
    expect(lines[1]).toBe(`- ${PART_KNOWLEDGE[0].key}: ${PART_KNOWLEDGE[0].nameAr} (${PART_KNOWLEDGE[0].aliases.join('، ')})`);
    expect(PART_KNOWLEDGE_INDEX.length).toBeLessThanOrEqual(3600);
  });
});
