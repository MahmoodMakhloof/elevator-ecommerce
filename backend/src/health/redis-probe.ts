import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import Redis from "ioredis";

/**
 * Dedicated Redis connection for the readiness probe.
 *
 * The throttler / cron-lock clients use `retryStrategy: () => null`, so once
 * they lose Redis they never reconnect: asking them would report "down"
 * forever after one blip. This client keeps reconnecting in the background
 * and has no offline queue, so a ping while disconnected rejects at once
 * instead of hanging until the caller's timeout.
 *
 * `enabled` is false when the app is configured not to use Redis at all
 * (THROTTLE_STORAGE=memory); readiness then reports the check as skipped.
 */
@Injectable()
export class RedisProbe implements OnModuleDestroy {
  private readonly logger = new Logger(RedisProbe.name);
  private client?: Redis;

  get enabled(): boolean {
    return process.env.THROTTLE_STORAGE !== "memory";
  }

  private connection(): Redis {
    if (this.client) return this.client;
    const common = {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      connectTimeout: 1000,
      retryStrategy: (times: number) => Math.min(times * 500, 5000),
    };
    const url = process.env.REDIS_URL;
    this.client = url
      ? new Redis(url, common)
      : new Redis({
          ...common,
          host: process.env.REDIS_HOST || "localhost",
          port: parseInt(process.env.REDIS_PORT || "6379", 10),
          password: process.env.REDIS_PASSWORD || undefined,
          db: parseInt(process.env.REDIS_DB || "0", 10),
        });
    // Never let a connection error surface as an unhandled 'error' event; the
    // message can carry the host, so it goes to debug logs only.
    this.client.on("error", (err) =>
      this.logger.debug(`readiness redis: ${err.message}`),
    );
    return this.client;
  }

  async ping(): Promise<void> {
    const client = this.connection();
    if (client.status === "wait") {
      await client.connect().catch(() => undefined);
    }
    const reply = await client.ping();
    if (reply !== "PONG") throw new Error("unexpected PING reply");
  }

  onModuleDestroy() {
    this.client?.disconnect();
  }
}
