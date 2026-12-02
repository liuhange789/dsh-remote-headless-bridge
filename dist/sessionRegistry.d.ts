import type { ActiveSession } from './types.js';
export declare class SessionRegistry {
    private readonly sessions;
    private readonly maxConcurrent;
    private active;
    constructor(maxConcurrent: number);
    tryAcquire(): boolean;
    register(session: ActiveSession): void;
    unregister(sessionId: string): void;
    get size(): number;
    terminateAll(): void;
}
