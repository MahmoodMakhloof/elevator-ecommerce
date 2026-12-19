import { AssistantNotesService, NOTE_LIMITS, factsBlock, noteKey } from './assistant-notes.service';
import { searchVariants } from '../tools/chat-tools.service';

describe('assistant learning', () => {
  it('builds the approved-facts block within its budget, newest first', () => {
    expect(factsBlock([])).toBe('');
    const block = factsBlock(['أ'.repeat(30), 'ب'.repeat(30)], 60);
    expect(block).toContain('## خبرة مونترا');
    expect(block).toContain('أ'.repeat(30));
    expect(block).not.toContain('ب'.repeat(30));
  });

  it('keys notes by their normalised text', () => {
    expect(noteKey('  ماكينة  ١٠ حصان ')).toBe(noteKey('ماكينه 10 حصان'));
  });

  it('only approved facts reach the prompt; a proposed fact waits as PENDING', async () => {
    const assistantNote = {
      count: jest.fn().mockResolvedValue(0),
      upsert: jest.fn().mockResolvedValue({}),
      findMany: jest.fn().mockResolvedValue([{ text: 'العملاء بيقولوا «كالون» على قفل الباب' }]),
    };
    const svc = new AssistantNotesService({ assistantNote } as any);
    await expect(svc.proposeFact('الماكينة 630 كجم غالبًا 10 حصان')).resolves.toEqual({ ok: true });
    expect(assistantNote.upsert.mock.calls[0][0].create).toMatchObject({ kind: 'FACT' });
    expect(assistantNote.upsert.mock.calls[0][0].create.status).toBeUndefined();
    expect(assistantNote.findMany.mock.calls).toHaveLength(0);
    expect(await svc.promptBlock()).toContain('كالون');
    expect(assistantNote.findMany.mock.calls[0][0].where).toEqual({ kind: 'FACT', status: 'APPROVED' });
  });

  it('stops taking proposals when the review queue is full', async () => {
    const assistantNote = { count: jest.fn().mockResolvedValue(NOTE_LIMITS.maxPending), upsert: jest.fn() };
    const svc = new AssistantNotesService({ assistantNote } as any);
    await expect(svc.proposeFact('معلومة جديدة مفيدة')).resolves.toEqual({ ok: false, code: 'QUEUE_FULL' });
    expect(assistantNote.upsert).not.toHaveBeenCalled();
  });
});

describe('searchVariants', () => {
  it('tries Latin digits, Arabic brand names in Latin, then without units', () => {
    expect(searchVariants('جيربوكس ١٠ حصان')).toEqual(['جيربوكس 10 حصان', 'جيربوكس']);
    expect(searchVariants('ماكينه مونتناري')).toEqual(['ماكينه مونتناري', 'ماكينه Montanari', 'ماكينه', 'Montanari']);
  });
});
