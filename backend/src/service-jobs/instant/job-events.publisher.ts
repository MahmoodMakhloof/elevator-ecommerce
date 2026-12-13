/**
 * Realtime hook for INSTANT jobs: called after every committed transition so a
 * socket gateway can tell the clients "refetch job X" (`job.updated {jobId,
 * version}`). The default binding does nothing: clients poll (customer job
 * screen and technician pending/active every 5 s in the foreground) and
 * pushes/notifications cover the background. A later PR binds
 * JOB_EVENTS_PUBLISHER to the managed-market gateway without touching callers.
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
