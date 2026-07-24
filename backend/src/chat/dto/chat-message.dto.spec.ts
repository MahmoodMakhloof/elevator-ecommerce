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
});
