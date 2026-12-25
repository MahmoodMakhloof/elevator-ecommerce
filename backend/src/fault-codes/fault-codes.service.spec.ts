import * as XLSX from 'xlsx';
import { FaultCodesService } from './fault-codes.service';
import { IMPORT_COLUMNS } from './fault-codes.rules';

// Fixtures are deliberately fake (TEST-BRAND, X-00): the library never ships invented code meanings.
const reviewed = {
  id: 'c1',
  modelId: 'm1',
  code: 'X-00',
  codeSlug: 'x-00',
  meaningAr: 'معنى تجريبي',
  meaningEn: null,
  causesAr: ['a'],
  causesEn: null,
  checkStepsAr: null,
  checkStepsEn: null,
  relatedItemIds: [],
  relatedCategoryIds: [],
  sourceType: 'MANUFACTURER_MANUAL',
  sourceNote: 'TEST manual p.1',
  sourceUrl: null,
  status: 'REVIEWED',
};

function svc(prisma: any) {
  return new FaultCodesService(prisma);
}

function sheet(rows: Array<Record<string, string>>): Buffer {
  const ws = XLSX.utils.aoa_to_sheet([[...IMPORT_COLUMNS], ...rows.map((r) => IMPORT_COLUMNS.map((c) => r[c] ?? ''))]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'codes');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

describe('FaultCodesService — public reads are REVIEWED only', () => {
  it('the code page and the search never ask for drafts', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const findMany = jest.fn().mockResolvedValue([]);
    const s = svc({ faultCode: { findFirst, findMany } });
    await expect(s.publicCode('b', 'm', 'x-00')).rejects.toThrow('not found');
    expect(findFirst.mock.calls[0][0].where.status).toBe('REVIEWED');
    await s.publicSearch('X-00');
    expect(findMany.mock.calls[0][0].where.status).toBe('REVIEWED');
    await s.publicPaths();
    expect(findMany.mock.calls[1][0].where.status).toBe('REVIEWED');
  });

  it('an empty search does not hit the database', async () => {
    const findMany = jest.fn();
    expect((await svc({ faultCode: { findMany } }).publicSearch('   ')).results).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe('FaultCodesService — review workflow', () => {
  it('review records who and when', async () => {
    const update = jest.fn().mockResolvedValue({});
    const s = svc({ faultCode: { findUnique: jest.fn().mockResolvedValue({ ...reviewed, status: 'DRAFT' }), update } });
    await s.review('admin1', 'c1');
    const data = update.mock.calls[0][0].data;
    expect(data.status).toBe('REVIEWED');
    expect(data.reviewedById).toBe('admin1');
    expect(data.reviewedAt instanceof Date).toBe(true);
  });

  it('a code without a source cannot be reviewed', async () => {
    const update = jest.fn();
    const s = svc({ faultCode: { findUnique: jest.fn().mockResolvedValue({ ...reviewed, status: 'DRAFT', sourceNote: '' }), update } });
    await expect(s.review('admin1', 'c1')).rejects.toThrow('Invalid fault code');
    expect(update).not.toHaveBeenCalled();
  });

  it('editing a reviewed code’s content sends it back to draft', async () => {
    const update = jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ ...reviewed, ...data }));
    const s = svc({ faultCode: { findUnique: jest.fn().mockResolvedValue(reviewed), update } });
    const r = await s.updateCode('admin1', 'c1', { causesAr: ['a', 'b'] });
    expect(r.reviewReset).toBe(true);
    expect(update.mock.calls[0][0].data.status).toBe('DRAFT');
    expect(update.mock.calls[0][0].data.reviewedById).toBeNull();
  });

  it('a reviewed code cannot be deleted; a draft can', async () => {
    const del = jest.fn().mockResolvedValue({});
    await expect(svc({ faultCode: { findUnique: jest.fn().mockResolvedValue({ status: 'REVIEWED' }), delete: del } }).deleteCode('c1')).rejects.toThrow('Unpublish');
    expect(del).not.toHaveBeenCalled();
    await svc({ faultCode: { findUnique: jest.fn().mockResolvedValue({ status: 'DRAFT' }), delete: del } }).deleteCode('c1');
    expect(del).toHaveBeenCalledTimes(1);
  });

  it('new codes are always drafts', async () => {
    const create = jest.fn().mockResolvedValue({});
    const s = svc({
      faultCode: { create },
      faultCodeModel: { findUnique: jest.fn().mockResolvedValue({ id: 'm1' }) },
      item: { count: jest.fn() },
      category: { count: jest.fn() },
    });
    await s.createCode('admin1', { modelId: 'm1', code: 'x-00', meaningAr: 'م', sourceType: 'MANUFACTURER_MANUAL', sourceNote: 'TEST' });
    expect(create.mock.calls[0][0].data.status).toBe('DRAFT');
    expect(create.mock.calls[0][0].data.code).toBe('X-00');
    expect(create.mock.calls[0][0].data.codeSlug).toBe('x-00');
  });
});

describe('FaultCodesService — Excel import', () => {
  const base = { brand: 'TEST-BRAND', model: 'TEST-MODEL', meaning_ar: 'معنى تجريبي', source_type: 'MANUFACTURER_MANUAL', source_note: 'TEST manual' };
  const prisma = () => ({
    faultCodeBrand: { findMany: jest.fn().mockResolvedValue([{ id: 'b1', slug: 'test-brand' }]), upsert: jest.fn() },
    faultCodeModel: { findMany: jest.fn().mockResolvedValue([{ id: 'm1', slug: 'test-model', brandId: 'b1' }]), upsert: jest.fn() },
    faultCode: {
      findMany: jest.fn().mockResolvedValue([{ id: 'c1', modelId: 'm1', codeSlug: 'x-00', status: 'REVIEWED' }]),
      create: jest.fn().mockResolvedValue({ id: 'n', modelId: 'm1', codeSlug: 'x-01', status: 'DRAFT' }),
      update: jest.fn(),
    },
    item: { findMany: jest.fn().mockResolvedValue([]) },
    category: { findMany: jest.fn().mockResolvedValue([]) },
  });

  it('dry run reports per row and writes nothing; reviewed codes are never overwritten', async () => {
    const p = prisma();
    const file = sheet([
      { ...base, code: 'X-00' }, // already reviewed
      { ...base, code: 'X-01' }, // new draft
      { ...base, code: 'X-02', source_note: '' }, // no source
      { ...base, code: 'X-03', related_item_slugs: 'no-such-item' },
    ]);
    const r = await svc(p).importExcel('admin1', file, true);
    expect(r.rows.map((x) => x.action)).toEqual(['SKIP_REVIEWED', 'CREATE', 'ERROR', 'ERROR']);
    expect(r.rows[2].problems).toEqual(['SOURCE_NOTE_REQUIRED']);
    expect(r.rows[3].problems).toEqual(['ITEM_NOT_FOUND']);
    expect(p.faultCode.create).not.toHaveBeenCalled();
    expect(p.faultCode.update).not.toHaveBeenCalled();
  });

  it('commit creates drafts only', async () => {
    const p = prisma();
    const r = await svc(p).importExcel('admin1', sheet([{ ...base, code: 'X-01' }]), false);
    expect(r.created).toBe(1);
    expect(p.faultCode.create.mock.calls[0][0].data.status).toBe('DRAFT');
    expect(p.faultCode.create.mock.calls[0][0].data.createdById).toBe('admin1');
  });

  it('the template parses back with only its fake example row', async () => {
    const s = svc(prisma());
    const t = s.importTemplate();
    const ws = XLSX.read(t, { type: 'buffer' }).Sheets.codes;
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 }) as unknown[][];
    expect(rows[0]).toEqual([...IMPORT_COLUMNS]);
    expect(rows).toHaveLength(2);
  });
});

describe('FaultCodesService — what the assistant may say (lookUp)', () => {
  const kas = { slug: 'kas', name: 'KAS', nameAr: 'كاس', kind: 'CONTROL', models: [{ slug: 'control-card', name: 'control card', nameAr: 'كارت كاس', version: null, _count: { codes: 1 } }] };
  const row = {
    code: '16',
    codeSlug: '16',
    meaningAr: 'معنى تجريبي',
    meaningEn: null,
    segments: 'AG',
    displayNoteAr: null,
    model: { slug: 'control-card', name: 'control card', nameAr: 'كارت كاس', version: null, brand: { slug: 'kas', name: 'KAS', nameAr: 'كاس' } },
  };
  const make = (rows: unknown[] = [row]) => {
    const findMany = jest.fn().mockResolvedValue(rows);
    // The runs of numbers («0-31») are read apart: not what these tests count.
    const read = (args: any) => (args.distinct ? Promise.resolve([{ code: '0-31' }]) : findMany(args));
    return { findMany, s: svc({ faultCode: { findMany: read }, faultCodeBrand: { findMany: jest.fn().mockResolvedValue([kas]) }, faultCodeModel: { findMany: jest.fn().mockResolvedValue([]) } }) };
  };

  it('reads reviewed codes only, by code or by the lit bars', async () => {
    const { s, findMany } = make();
    const r = await s.lookUp({ code: '16', text: 'كارت كاس كود 16' });
    expect(findMany.mock.calls[0][0].where).toEqual({ status: 'REVIEWED', OR: [{ code: { in: ['16', '0-31'] } }] });
    expect(r).toMatchObject({ board: 'NAMED', codes: [{ code: '16', board: 'كارت كاس KAS', meaningAr: 'معنى تجريبي', display: 'bars A G', path: '/fault-codes/kas/control-card/16' }] });
    await s.lookUp({ segments: 'g a' });
    expect(findMany.mock.calls[1][0].where.OR).toEqual([{ segments: 'AG' }]);
  });

  it('gives nothing for a card the library does not have, though the number exists on another', async () => {
    const r = await make().s.lookUp({ code: '16', text: 'كارت حسين كود 16' });
    expect(r.codes).toEqual([]);
    expect(r.boards).toEqual(['كارت كاس KAS']);
  });

  it('a card nobody named: the code, and that the card was not said', async () => {
    expect(await make().s.lookUp({ code: '16', text: 'ظهر كود 16' })).toMatchObject({ board: 'UNKNOWN', codes: [{ code: '16' }] });
  });

  it('the brand’s name is no part of the code; a floor number that comes and goes is a code with a note', async () => {
    const { s, findMany } = make();
    for (const code of ['KAS 16', 'KAS16', 'kas-16']) await s.lookUp({ code });
    expect(findMany.mock.calls.map((c) => c[0].where.OR)).toEqual([[{ code: { in: ['16', '0-31'] } }], [{ code: { in: ['16', '0-31'] } }], [{ code: { in: ['16', '0-31'] } }]]);
    await s.lookUp({ code: '', moving: true });
    expect(findMany.mock.calls[3][0].where.OR).toEqual([{ segments: null, displayNoteAr: { contains: 'رقم الدور' } }]);
  });

  it('a code outside every run is only itself', async () => {
    const { s, findMany } = make();
    await s.lookUp({ code: '81' });
    expect(findMany.mock.calls[0][0].where.OR).toEqual([{ code: { in: ['81'] } }]);
  });

  it('asks the database for nothing when there is no code and no shape', async () => {
    const { s, findMany } = make();
    expect((await s.lookUp({ code: '', segments: 'Z' })).codes).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
