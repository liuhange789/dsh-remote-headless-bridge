import type { LogFn } from './types.js';

export interface AuditRecord {
  source: string;
  method: string;
  path: string;
  statusCode: number;
  timestamp: string;
  sessionId?: string;
}

export class AuditLogger {
  private readonly log: LogFn;

  constructor(log: LogFn) {
    this.log = log;
  }

  record(entry: AuditRecord): void {
    this.log('info', '[headless-bridge] audit', {
      source: entry.source,
      method: entry.method,
      path: entry.path,
      statusCode: entry.statusCode,
      timestamp: entry.timestamp,
      ...(entry.sessionId !== undefined ? { sessionId: entry.sessionId } : {}),
    });
  }

  nowIso(): string {
    return new Date().toISOString();
  }
}