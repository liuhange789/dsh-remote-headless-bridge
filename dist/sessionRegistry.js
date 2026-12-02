export class SessionRegistry {
    sessions = new Map();
    maxConcurrent;
    active = 0;
    constructor(maxConcurrent) {
        this.maxConcurrent = maxConcurrent;
    }
    tryAcquire() {
        if (this.active >= this.maxConcurrent)
            return false;
        this.active += 1;
        return true;
    }
    register(session) {
        this.sessions.set(session.sessionId, session);
    }
    unregister(sessionId) {
        this.sessions.delete(sessionId);
        if (this.active > 0)
            this.active -= 1;
    }
    get size() {
        return this.sessions.size;
    }
    terminateAll() {
        for (const session of this.sessions.values()) {
            try {
                session.abortController.abort();
            }
            catch {
                // ignore abort errors during teardown
            }
        }
        this.sessions.clear();
        this.active = 0;
    }
}
