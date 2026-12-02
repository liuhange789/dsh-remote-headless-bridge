export class AuditLogger {
    log;
    constructor(log) {
        this.log = log;
    }
    record(entry) {
        this.log('info', '[headless-bridge] audit', {
            source: entry.source,
            method: entry.method,
            path: entry.path,
            statusCode: entry.statusCode,
            timestamp: entry.timestamp,
            ...(entry.sessionId !== undefined ? { sessionId: entry.sessionId } : {}),
        });
    }
    nowIso() {
        return new Date().toISOString();
    }
}
