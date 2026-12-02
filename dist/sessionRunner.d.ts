import type { HostSessionApi, SessionRunInput, SessionRunResult, SessionRunner } from './types.js';
export declare class HostSessionRunner implements SessionRunner {
    private readonly sessions;
    private readonly onLeak?;
    constructor(sessions: HostSessionApi, onLeak?: (sessionId: string) => void);
    run(input: SessionRunInput, abortSignal: AbortSignal): Promise<SessionRunResult>;
    terminate(_sessionId: string): Promise<boolean>;
    private terminateWithConfirm;
}
