import type { LogFn } from './types.js';
export interface AuditRecord {
    source: string;
    method: string;
    path: string;
    statusCode: number;
    timestamp: string;
    sessionId?: string;
}
export declare class AuditLogger {
    private readonly log;
    constructor(log: LogFn);
    record(entry: AuditRecord): void;
    nowIso(): string;
}
