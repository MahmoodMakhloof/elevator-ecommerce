import { ProviderSession, QrCode, WhatsAppProvider } from '../providers/whatsapp.provider';

/** In-memory provider for unit tests: records every call, fails on demand. */
export class FakeWhatsAppProvider extends WhatsAppProvider {
  calls: unknown[][] = [];
  session: ProviderSession = { status: 'WORKING', me: { id: '201000000000@c.us', pushName: 'Montra' } };
  phones: Record<string, string | null> = {};
  failSendText: Error | null = null;
  failTyping: Error | null = null;
  /** Files downloadMedia serves, by url; anything else is null. */
  media: Record<string, Buffer> = {};
  failDownload: Error | null = null;
  private seq = 0;

  async getSession() {
    this.calls.push(['getSession']);
    return this.session;
  }
  async ensureSession() {
    this.calls.push(['ensureSession']);
  }
  async getQr(): Promise<QrCode> {
    this.calls.push(['getQr']);
    return { mimetype: 'image/png', data: 'QR' };
  }
  async logout() {
    this.calls.push(['logout']);
  }
  async restart() {
    this.calls.push(['restart']);
  }
  async sendText(chatId: string, text: string) {
    this.calls.push(['sendText', chatId, text]);
    if (this.failSendText) throw this.failSendText;
    return { id: `wa-${++this.seq}` };
  }
  async sendSeen(chatId: string) {
    this.calls.push(['sendSeen', chatId]);
  }
  async startTyping(chatId: string) {
    this.calls.push(['startTyping', chatId]);
    if (this.failTyping) throw this.failTyping;
  }
  async stopTyping(chatId: string) {
    this.calls.push(['stopTyping', chatId]);
    if (this.failTyping) throw this.failTyping;
  }
  async resolvePhone(chatId: string) {
    this.calls.push(['resolvePhone', chatId]);
    if (chatId in this.phones) return this.phones[chatId];
    const m = /^(\d+)@c\.us$/.exec(chatId);
    return m ? m[1] : null;
  }
  async downloadMedia(url: string) {
    this.calls.push(['downloadMedia', url]);
    if (this.failDownload) throw this.failDownload;
    return url in this.media ? { data: this.media[url] } : null;
  }
}
