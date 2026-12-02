import type { HostSessionApi, LogFn, SessionRunInput, SessionRunResult, SessionRunner } from './types.js';
export declare class ChildProcessSessionRunner implements SessionRunner {
    private readonly dshBin;
    constructor(dshBin: string);
    run(input: SessionRunInput, abortSignal: AbortSignal): Promise<SessionRunResult>;
    terminate(_sessionId: string): Promise<boolean>;
}
export declare function createSessionRunner(env: NodeJS.ProcessEnv, log: LogFn, hostSessionApi?: HostSessionApi): SessionRunner;
