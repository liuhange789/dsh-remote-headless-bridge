export type Disposer = () => void;
export interface ActiveSession {
    sessionId: string;
    startedAt: number;
    timeoutAt: number;
    abortController: AbortController;
}
export interface SessionRunInput {
    prompt: string;
    timeoutMs: number;
}
export interface SessionRunOutcome {
    output: string;
    toolCalls: number;
    sessionId: string;
}
export type SessionRunResult = {
    ok: true;
    outcome: SessionRunOutcome;
} | {
    ok: false;
    code: 'timeout';
    sessionId: string;
} | {
    ok: false;
    code: 'internal_error';
    message: string;
    sessionId: string;
};
export interface SessionRunner {
    run(input: SessionRunInput, abortSignal: AbortSignal): Promise<SessionRunResult>;
    terminate(sessionId: string): Promise<boolean>;
}
export interface HostSession {
    run(prompt: string): Promise<{
        text?: string;
        output?: string;
        toolCallCount?: number;
    }>;
    terminate?(): Promise<void>;
}
export interface HostSessionApi {
    createSession(options?: {
        isolated?: boolean;
    }): Promise<HostSession>;
}
export interface DshLogger {
    info(message: string): void;
    warn(message: string): void;
    error(message: string): void;
    debug?(message: string): void;
}
export interface DshHostContext {
    logger?: DshLogger;
    log?(level: 'info' | 'warn' | 'error', message: string, fields?: Record<string, unknown>): void;
    on(eventName: string, handler: (...args: unknown[]) => unknown): Disposer;
    effect<T>(fn: () => Disposer | Promise<Disposer>): T;
}
export type LogFn = (level: 'debug' | 'info' | 'warn' | 'error', message: string, fields?: Record<string, unknown>) => void;
export declare function createLog(ctx: DshHostContext): LogFn;
