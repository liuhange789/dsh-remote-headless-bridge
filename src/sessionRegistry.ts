import type { ActiveSession } from './types.js';

export class SessionRegistry {
  private readonly sessions = new Map<string, ActiveSession>();
  private readonly maxConcurrent: number;
  private active = 0;

  constructor(maxConcurrent: number) {
    this.maxConcurrent = maxConcurrent;
  }

  tryAcquire(): boolean {
    if (this.active >= this.maxConcurrent) return false;
    this.active += 1;
    return true;
  }

  register(session: ActiveSession): void {
    this.sessions.set(session.sessionId, session);
  }

  unregister(sessionId: string): void {
    this.sessions.delete(sessionId);
    if (this.active > 0) this.active -= 1;
  }

  get size(): number {
    return this.sessions.size;
  }

  terminateAll(): void {
    for (const session of this.sessions.values()) {
      try {
        session.abortController.abort();
      } catch {
        // ignore abort errors during teardown
      }
    }
    this.sessions.clear();
    this.active = 0;
  }
}