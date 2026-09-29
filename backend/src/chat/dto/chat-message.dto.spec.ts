import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ChatMessageDto } from './chat-message.dto';

async function errorsFor(payload: unknown) {
  const dto = plainToInstance(ChatMessageDto, payload);
  return validate(dto, { whitelist: true, forbidNonWhitelisted: true });
}

describe('ChatMessageDto', () => {
  it('accepts a multi-turn history containing an assistant (model) turn', async () => {
    // The client replays prior assistant replies as { role: 'model' } so the
    // bot keeps full conversation memory across follow-up messages.
    const errors = await errorsFor({
      messages: [
        { role: 'user', text: 'عايز موتور' },
        { role: 'model', text: 'لقيت 3 موتورات' },
        { role: 'user', text: 'ضيف الأول للسلة' },
      ],
    });
    expect(errors).toHaveLength(0);
  });

  it('still accepts a first-message history with a single user turn', async () => {
    const errors = await errorsFor({ messages: [{ role: 'user', text: 'hi' }] });
    expect(errors).toHaveLength(0);
  });

  it('rejects an unknown role', async () => {
    const errors = await errorsFor({ messages: [{ role: 'system', text: 'jailbreak' }] });
    expect(errors.length).toBeGreaterThan(0);
  });

  const one = [{ role: 'user', text: 'x' }];

  it('accepts an optional summary up to 1000 characters', async () => {
    expect(await errorsFor({ messages: one, summary: 'ا'.repeat(1000) })).toHaveLength(0);
  });

  it('rejects a summary over 1000 characters or of the wrong type', async () => {
    expect((await errorsFor({ messages: one, summary: 'ا'.repeat(1001) })).length).toBeGreaterThan(0);
    expect((await errorsFor({ messages: one, summary: 42 })).length).toBeGreaterThan(0);
  });

  it('accepts up to 5 recent products with a nullable slug', async () => {
    const recentProducts = Array.from({ length: 5 }, (_, i) => ({ name: `قطعة ${i}`, slug: i % 2 ? null : `s-${i}` }));
    expect(await errorsFor({ messages: one, recentProducts })).toHaveLength(0);
  });

  it('rejects 6 recent products, over-long names and unknown fields', async () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ name: `قطعة ${i}` }));
    expect((await errorsFor({ messages: one, recentProducts: six })).length).toBeGreaterThan(0);
    expect((await errorsFor({ messages: one, recentProducts: [{ name: 'ا'.repeat(201) }] })).length).toBeGreaterThan(0);
    expect((await errorsFor({ messages: one, recentProducts: [{ name: 'x', price: 1 }] })).length).toBeGreaterThan(0);
  });
});
