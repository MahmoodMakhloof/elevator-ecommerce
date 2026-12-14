import { Injectable } from '@nestjs/common';
import { MarketChatBus } from '../../market-chat/market-chat.bus';

/**
 * Realtime hook for INSTANT jobs: called after every committed transition so a
 * socket gateway can tell the clients "refetch job X" (`job.updated {jobId,
 * version}`). Clients also poll (customer job screen and technician
 * pending/active every 5 s in the foreground) and pushes/notifications cover
 * the background. ProvidersModule binds JOB_EVENTS_PUBLISHER to the
 * managed-market gateway bus (SocketJobEventsPublisher); unit tests use the no-op.
 */
export interface JobEventsPublisher {
  /** Never throws into the caller's flow (publishers swallow their own errors). */
  publish(userIds: string[], jobId: string, version: number): void | Promise<void>;
}

export const JOB_EVENTS_PUBLISHER = Symbol('JOB_EVENTS_PUBLISHER');

export class NoopJobEventsPublisher implements JobEventsPublisher {
  publish(): void {
    /* polling + push only */
  }
}

/**
 * The real binding (ProvidersModule): the managed-market socket gateway's in-process bus. Every committed transition
 * becomes `job.updated {jobId, version}` in the parties' `user:<id>` rooms; the client refetches over REST and keeps
 * polling as the fallback (a socket only hears events published on its own API instance).
 */
@Injectable()
export class SocketJobEventsPublisher implements JobEventsPublisher {
  constructor(private readonly bus: MarketChatBus) {}

  publish(userIds: string[], jobId: string, version: number): void {
    this.bus.publish({ type: 'job', jobId, version, userIds });
  }
}
