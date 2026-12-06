import {
  ConversationSummarizer,
  SUMMARY_MAX_CHARS,
  cleanSummary,
  renderTranscript,
} from './conversation-summarizer';

describe('cleanSummary', () => {
  it('strips html, phone numbers and emails, and collapses whitespace', () => {
    const out = cleanSummary('<b>العميل</b> رقمه 0101 234 5678 وإيميله a@b.com\n\nعايز كالون');
    expect(out).toBe('العميل رقمه وإيميله عايز كالون');
  });

  it('removes Arabic-Indic and +20 phone numbers too', () => {
    expect(cleanSummary('كلمني على ٠١٠١٢٣٤٥٦٧٨ أو +20 100 000 0000')).toBe('كلمني على أو');
  });

  it.each([
    ['dots', 'رقمي 010.1234.5678 كلمني'],
    ['slashes', 'رقمي 010/1234/5678 كلمني'],
    ['parentheses', 'رقمي (010) 1234 5678 كلمني'],
    ['RLM mark', 'رقمي 010\u200F1234\u200F5678 كلمني'],
    ['Persian digits', 'رقمي ۰۱۰۱۲۳۴۵۶۷۸ كلمني'],
  ])('removes phone numbers written with %s', (_n, input) => {
    expect(cleanSummary(input)).toBe('رقمي كلمني');
  });

  it('keeps short numbers such as floors and loads', () => {
    expect(cleanSummary('مصعد 8 أدوار حمولة 630 كيلو')).toBe('مصعد 8 أدوار حمولة 630 كيلو');
    expect(cleanSummary('630 1000 كيلو 8 أدوار')).toBe('630 1000 كيلو 8 أدوار');
  });

  it(`caps the summary at ${SUMMARY_MAX_CHARS} characters`, () => {
    expect(cleanSummary('ا'.repeat(900))).toHaveLength(SUMMARY_MAX_CHARS);
  });
});

describe('renderTranscript', () => {
  it('labels each side, drops empty turns and strips html from model turns', () => {
    expect(
      renderTranscript([
        { role: 'user', text: 'عايز موتور' },
        { role: 'model', text: '<b>لقيت</b> موتورين' },
        { role: 'user', text: '   ' },
      ]),
    ).toBe('العميل: عايز موتور\nالمساعد: لقيت موتورين');
  });
});

describe('ConversationSummarizer', () => {
  const llm = { generate: jest.fn() };
  const config = { get: jest.fn() };
  let summarizer: ConversationSummarizer;

  beforeEach(() => {
    jest.clearAllMocks();
    config.get.mockReturnValue(undefined);
    summarizer = new ConversationSummarizer(llm as any, config as any);
  });

  it('makes one call with no tools, the summarizer instructions and the previous summary', async () => {
    llm.generate.mockResolvedValue({ text: 'العميل عايز موتور باب' });

    const out = await summarizer.summarize('ملخص قديم', [{ role: 'user', text: 'عايز موتور باب' }]);

    expect(out).toBe('العميل عايز موتور باب');
    expect(llm.generate).toHaveBeenCalledTimes(1);
    const params = llm.generate.mock.calls[0][0];
    expect(params.tools).toEqual([]);
    expect(params.system).toContain('ممنوع تكتب أرقام تليفونات أو عناوين');
    expect(params.history).toHaveLength(1);
    expect(params.history[0].text).toContain('ملخص قديم');
    expect(params.history[0].text).toContain('العميل: عايز موتور باب');
    expect(params.model).toBeUndefined();
  });

  it('uses OPENAI_SUMMARY_MODEL when it is set', async () => {
    config.get.mockImplementation((k: string) => (k === 'OPENAI_SUMMARY_MODEL' ? 'cheap-model' : undefined));
    llm.generate.mockResolvedValue({ text: 'ملخص' });

    await summarizer.summarize(null, [{ role: 'user', text: 'سلام' }]);

    expect(llm.generate.mock.calls[0][0].model).toBe('cheap-model');
  });

  it('prefers LLM_SUMMARY_MODEL over OPENAI_SUMMARY_MODEL', async () => {
    config.get.mockImplementation((k: string) => (k === 'LLM_SUMMARY_MODEL' ? 'qwen-small' : k === 'OPENAI_SUMMARY_MODEL' ? 'old' : undefined));
    llm.generate.mockResolvedValue({ text: 'ملخص' });

    await summarizer.summarize(null, [{ role: 'user', text: 'سلام' }]);

    expect(llm.generate.mock.calls[0][0].model).toBe('qwen-small');
  });

  it('cleans the model output before returning it', async () => {
    llm.generate.mockResolvedValue({ text: '<p>العميل رقمه 01012345678</p>' });
    expect(await summarizer.summarize(null, [{ role: 'user', text: 'x' }])).toBe('العميل رقمه');
  });

  it('returns null without calling the model when there is nothing to summarize', async () => {
    expect(await summarizer.summarize('قديم', [{ role: 'user', text: '  ' }])).toBeNull();
    expect(llm.generate).not.toHaveBeenCalled();
  });

  it('returns null instead of throwing when the model fails', async () => {
    llm.generate.mockRejectedValue(new Error('timeout'));
    expect(await summarizer.summarize('قديم', [{ role: 'user', text: 'x' }])).toBeNull();
  });

  it('returns null when the model answers with nothing usable', async () => {
    llm.generate.mockResolvedValue({ text: '<b> </b>' });
    expect(await summarizer.summarize(null, [{ role: 'user', text: 'x' }])).toBeNull();
  });
});
