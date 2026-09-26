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
    controller = new ChatController(chatService as any, {} as any);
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
});
