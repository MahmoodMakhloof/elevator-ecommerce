import { Injectable, Logger } from '@nestjs/common';
import type { ChatEvent } from './market-chat';

/**
 * In-process hand-off from the chat service to the socket gateway (no circular dependency: the service
 * publishes, the gateway subscribes). With several API instances behind the proxy a socket only hears
 * messages published on its own instance; clients therefore also poll the REST history (see the apps),
 * and a Redis adapter is the follow-up if the API is ever scaled out (docs/OPEN_MARKET.md).
 */
@Injectable()
export class MarketChatBus {
  private readonly logger = new Logger(MarketChatBus.name);
  private subs: Array<(e: ChatEvent) => void> = [];

  subscribe(fn: (e: ChatEvent) => void): () => void {
    this.subs.push(fn);
    return () => {
      this.subs = this.subs.filter((s) => s !== fn);
    };
  }

  publish(e: ChatEvent): void {
    for (const s of this.subs) {
      try {
        s(e);
      } catch (err) {
        this.logger.warn(`chat subscriber failed: ${(err as Error).message}`);
      }
    }
  }
}
