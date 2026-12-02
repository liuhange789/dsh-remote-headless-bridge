import { randomUUID } from 'node:crypto';
import type { HostSession, HostSessionApi, SessionRunInput, SessionRunResult, SessionRunner } from './types.js';

const TERMINATE_CONFIRM_MS = 5_000;

export class HostSessionRunner implements SessionRunner {
  private readonly sessions: HostSessionApi;
  private readonly onLeak?: (sessionId: string) => void;

  constructor(sessions: HostSessionApi, onLeak?: (sessionId: string) => void) {
    this.sessions = sessions;
    this.onLeak = onLeak;
  }

  async run(input: SessionRunInput, abortSignal: AbortSignal): Promise<SessionRunResult> {
    const sessionId = randomUUID();
    let session: HostSession;
    try {
      session = await this.sessions.createSession({ isolated: true });
    } catch (err) {
      return {
        ok: false,
        code: 'internal_error',
        message: `Failed to create isolated session: ${(err as Error).message}`,
        sessionId,
      };
    }

    let settled = false;
    const abortPromise = new Promise<'timeout' | 'aborted'>((resolve) => {
      abortSignal.addEventListener(
        'abort',
        () => {
          if (!settled) resolve('aborted');
        },
        { once: true },
      );
    });

    const timeoutTimer = setTimeout(() => {
      if (!settled) abortPromiseResolveTimeout();
    }, input.timeoutMs);
    timeoutTimer.unref();

    let abortPromiseResolveTimeout: () => void = () => {};
    const timeoutPromise = new Promise<'timeout'>((resolve) => {
      abortPromiseResolveTimeout = () => resolve('timeout');
    });

    const workPromise = (async () => {
      const raw = await session.run(input.prompt);
      return {
        output: typeof raw.text === 'string' ? raw.text : typeof raw.output === 'string' ? raw.output : '',
        toolCalls: typeof raw.toolCallCount === 'number' ? raw.toolCallCount : 0,
      };
    })();

    const winner = await Promise.race([
      workPromise.then((r) => ({ kind: 'work' as const, result: r })),
      timeoutPromise.then((k) => ({ kind: k })),
      abortPromise.then((k) => ({ kind: k })),
    ]);

    if (winner.kind === 'work') {
      settled = true;
      clearTimeout(timeoutTimer);
      return { ok: true, outcome: { ...winner.result, sessionId } };
    }

    settled = true;
    clearTimeout(timeoutTimer);
    void this.terminateWithConfirm(session, sessionId);
    if (winner.kind === 'timeout') {
      return { ok: false, code: 'timeout', sessionId };
    }
    return {
      ok: false,
      code: 'internal_error',
      message: 'Session aborted by shutdown coordinator.',
      sessionId,
    };
  }

  async terminate(_sessionId: string): Promise<boolean> {
    return true;
  }

  private async terminateWithConfirm(session: HostSession, sessionId: string): Promise<void> {
    if (typeof session.terminate !== 'function') {
      this.onLeak?.(sessionId);
      return;
    }
    let confirmed = false;
    const timer = setTimeout(() => {
      if (!confirmed) this.onLeak?.(sessionId);
    }, TERMINATE_CONFIRM_MS);
    timer.unref();
    try {
      await session.terminate();
      confirmed = true;
      clearTimeout(timer);
    } catch {
      clearTimeout(timer);
      this.onLeak?.(sessionId);
    }
  }
}