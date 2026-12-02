import { randomUUID } from 'node:crypto';
const TERMINATE_CONFIRM_MS = 5_000;
export class HostSessionRunner {
    sessions;
    onLeak;
    constructor(sessions, onLeak) {
        this.sessions = sessions;
        this.onLeak = onLeak;
    }
    async run(input, abortSignal) {
        const sessionId = randomUUID();
        let session;
        try {
            session = await this.sessions.createSession({ isolated: true });
        }
        catch (err) {
            return {
                ok: false,
                code: 'internal_error',
                message: `Failed to create isolated session: ${err.message}`,
                sessionId,
            };
        }
        let settled = false;
        const abortPromise = new Promise((resolve) => {
            abortSignal.addEventListener('abort', () => {
                if (!settled)
                    resolve('aborted');
            }, { once: true });
        });
        const timeoutTimer = setTimeout(() => {
            if (!settled)
                abortPromiseResolveTimeout();
        }, input.timeoutMs);
        timeoutTimer.unref();
        let abortPromiseResolveTimeout = () => { };
        const timeoutPromise = new Promise((resolve) => {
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
            workPromise.then((r) => ({ kind: 'work', result: r })),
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
    async terminate(_sessionId) {
        return true;
    }
    async terminateWithConfirm(session, sessionId) {
        if (typeof session.terminate !== 'function') {
            this.onLeak?.(sessionId);
            return;
        }
        let confirmed = false;
        const timer = setTimeout(() => {
            if (!confirmed)
                this.onLeak?.(sessionId);
        }, TERMINATE_CONFIRM_MS);
        timer.unref();
        try {
            await session.terminate();
            confirmed = true;
            clearTimeout(timer);
        }
        catch {
            clearTimeout(timer);
            this.onLeak?.(sessionId);
        }
    }
}
