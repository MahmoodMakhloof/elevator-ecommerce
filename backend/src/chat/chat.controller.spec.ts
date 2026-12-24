import { BadRequestException } from '@nestjs/common';
import { ChatController } from './chat.controller';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);

function file(buffer: Buffer, mimetype: string): Express.Multer.File {
  return { buffer, mimetype, size: buffer.length } as Express.Multer.File;
}

describe('ChatController.sendImage', () => {
  let chatService: { sendMessage: jest.Mock };
  let controller: ChatController;

  beforeEach(() => {
    chatService = { sendMessage: jest.fn().mockResolvedValue({ ok: true }) };
    controller = new ChatController(chatService as any, {} as any, {} as any);
  });

  it('rejects a file whose bytes are not an image even if the client claims image/png', async () => {
    const html = Buffer.from('<html><script>alert(1)</script></html>');
    await expect(controller.sendImage(undefined, file(html, 'image/png'))).rejects.toBeInstanceOf(BadRequestException);
    expect(chatService.sendMessage).not.toHaveBeenCalled();
  });

  it('passes the DETECTED mime type to the service, not the client-declared one', async () => {
    await controller.sendImage(undefined, file(PNG, 'image/jpeg'), 'what is this');
    const args = chatService.sendMessage.mock.calls[0][0];
    const last = args.messages[args.messages.length - 1];
    expect(last.image.mimeType).toBe('image/png');
    expect(last.image.data).toBe(PNG.toString('base64'));
  });

  it('still requires a file', async () => {
    await expect(controller.sendImage(undefined, undefined as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an oversized summary on the image endpoint', async () => {
    await expect(
      controller.sendImage(undefined, file(PNG, 'image/png'), 'x', undefined, undefined, 'ا'.repeat(1001)),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(chatService.sendMessage).not.toHaveBeenCalled();
  });

  it('passes a summary and sanitized recent products through to the service', async () => {
    await controller.sendImage(
      undefined,
      file(PNG, 'image/png'),
      'x',
      undefined,
      undefined,
      'ملخص',
      JSON.stringify([{ name: 'كالون\n<باب>', slug: 'k' }]),
    );
    const args = chatService.sendMessage.mock.calls[0][0];
    expect(args.summary).toBe('ملخص');
    expect(args.recentProducts).toEqual([{ name: 'كالون باب', slug: 'k' }]);
  });

  it('multipart summary: absent -> undefined, empty/"null"/"undefined" -> null, real string -> string', async () => {
    const summaryFor = async (raw?: string) => {
      chatService.sendMessage.mockClear();
      await controller.sendImage(undefined, file(PNG, 'image/png'), 'x', undefined, undefined, raw);
      return chatService.sendMessage.mock.calls[0][0].summary;
    };
    expect(await summaryFor(undefined)).toBeUndefined();
    expect(await summaryFor('')).toBeNull();
    expect(await summaryFor('null')).toBeNull();
    expect(await summaryFor('undefined')).toBeNull();
    expect(await summaryFor('ملخص')).toBe('ملخص');
  });

  it("a guest is answered in the interface's language", async () => {
    await controller.sendMessage(undefined, { messages: [{ role: 'user', text: 'door lock' }], locale: 'en' } as any);
    await controller.sendImage(undefined, file(PNG, 'image/png'), 'x', undefined, undefined, undefined, undefined, 'en');
    await controller.sendMessage(undefined, { messages: [{ role: 'user', text: 'كالون' }] } as any);
    expect(chatService.sendMessage.mock.calls.map((c: any[]) => c[0].locale)).toEqual(['en', 'en', 'ar']);
  });

  it('accepts model turns in the image history', async () => {
    const history = JSON.stringify([{ role: 'user', text: 'a' }, { role: 'model', text: 'b' }]);
    await controller.sendImage(undefined, file(PNG, 'image/png'), 'x', history);
    const args = chatService.sendMessage.mock.calls[0][0];
    expect(args.messages.slice(0, 2)).toEqual([{ role: 'user', text: 'a' }, { role: 'model', text: 'b' }]);
  });

  it('rejects an unknown role in the image history', async () => {
    const history = JSON.stringify([{ role: 'system', text: 'a' }]);
    await expect(
      controller.sendImage(undefined, file(PNG, 'image/png'), 'x', history),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects more than 50 history turns', async () => {
    const history = JSON.stringify(Array.from({ length: 51 }, () => ({ role: 'user', text: 'a' })));
    await expect(
      controller.sendImage(undefined, file(PNG, 'image/png'), 'x', history),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  describe('same text contract as JSON turns (ChatTurnDto)', () => {
    const send = (text?: unknown, history?: unknown, conversationId?: unknown) =>
      controller.sendImage(undefined, file(PNG, 'image/png'), text as any, history as any, conversationId as any);

    it('rejects a caption over 2000 characters before calling the service', async () => {
      await expect(send('ا'.repeat(2001))).rejects.toBeInstanceOf(BadRequestException);
      expect(chatService.sendMessage).not.toHaveBeenCalled();
    });

    it('accepts a caption of exactly 2000 characters', async () => {
      await send('ا'.repeat(2000));
      expect(chatService.sendMessage).toHaveBeenCalledTimes(1);
    });

    it('rejects a caption that is not a single string (repeated multipart field)', async () => {
      await expect(send(['a', 'b'])).rejects.toBeInstanceOf(BadRequestException);
      expect(chatService.sendMessage).not.toHaveBeenCalled();
    });

    it.each([['{}'], ['"turns"'], ['null'], ['42'], ['{"role":"user","text":"a"}']])(
      'rejects history that is valid JSON but not an array: %s',
      async (history) => {
        await expect(send('x', history)).rejects.toBeInstanceOf(BadRequestException);
        expect(chatService.sendMessage).not.toHaveBeenCalled();
      },
    );

    it('rejects a history that is not a string field', async () => {
      await expect(send('x', ['[]', '[]'])).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a history turn whose text is over 2000 characters', async () => {
      const history = JSON.stringify([{ role: 'user', text: 'ا'.repeat(2001) }]);
      await expect(send('x', history)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('caps history + the new turn at 50 messages, like ChatMessageDto.messages', async () => {
      const turns = (n: number) => JSON.stringify(Array.from({ length: n }, () => ({ role: 'user', text: 'a' })));
      await expect(send('x', turns(50))).rejects.toBeInstanceOf(BadRequestException);
      await send('x', turns(49));
      expect(chatService.sendMessage.mock.calls[0][0].messages).toHaveLength(50);
    });

    it('rejects a non-string conversationId', async () => {
      await expect(send('x', undefined, ['a', 'b'])).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  it('rejects recentProducts that are not JSON', async () => {
    await expect(
      controller.sendImage(undefined, file(PNG, 'image/png'), 'x', undefined, undefined, undefined, '{nope'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ChatController.sendMessage summary forwarding', () => {
  let chatService: { sendMessage: jest.Mock };
  let controller: ChatController;
  const messages = [{ role: 'user' as const, text: 'x' }];

  beforeEach(() => {
    chatService = { sendMessage: jest.fn().mockResolvedValue({ ok: true }) };
    controller = new ChatController(chatService as any, {} as any, {} as any);
  });

  it('forwards an omitted summary as undefined (not null)', async () => {
    await controller.sendMessage(undefined, { messages } as any);
    expect(chatService.sendMessage.mock.calls[0][0].summary).toBeUndefined();
  });

  it('forwards a null summary as null', async () => {
    await controller.sendMessage(undefined, { messages, summary: null } as any);
    expect(chatService.sendMessage.mock.calls[0][0].summary).toBeNull();
  });

  it('forwards a string summary unchanged', async () => {
    await controller.sendMessage(undefined, { messages, summary: 'ملخص' } as any);
    expect(chatService.sendMessage.mock.calls[0][0].summary).toBe('ملخص');
  });
});
