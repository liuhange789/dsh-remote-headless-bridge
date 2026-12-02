import { timingSafeEqual } from 'node:crypto';
export function extractBearerToken(authorizationHeader) {
    if (typeof authorizationHeader !== 'string')
        return null;
    const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader.trim());
    return match ? match[1] : null;
}
function safeTokenEquals(received, expected) {
    if (received === null)
        return false;
    const a = Buffer.from(received, 'utf-8');
    const b = Buffer.from(expected, 'utf-8');
    const len = Math.max(a.length, b.length);
    const aPadded = Buffer.concat([a, Buffer.alloc(Math.max(0, len - a.length))]);
    const bPadded = Buffer.concat([b, Buffer.alloc(Math.max(0, len - b.length))]);
    return timingSafeEqual(aPadded, bPadded) && a.length === b.length;
}
export function verifyBearerToken(authorizationHeader, expectedToken) {
    if (!expectedToken)
        return false;
    return safeTokenEquals(extractBearerToken(authorizationHeader), expectedToken);
}
export class RateLimiter {
    maxFailures;
    lockMs;
    now;
    entries = new Map();
    constructor(options = {}) {
        this.maxFailures = options.maxFailures ?? 10;
        this.lockMs = options.lockMs ?? 60_000;
        this.now = options.now ?? (() => Date.now());
    }
    check(source) {
        const entry = this.entries.get(source);
        if (!entry)
            return { locked: false, retryAfterSeconds: 0 };
        if (entry.lockedUntil > 0 && entry.lockedUntil > this.now()) {
            return { locked: true, retryAfterSeconds: Math.ceil((entry.lockedUntil - this.now()) / 1000) };
        }
        if (entry.lockedUntil !== 0 && entry.lockedUntil <= this.now()) {
            this.entries.delete(source);
        }
        return { locked: false, retryAfterSeconds: 0 };
    }
    recordFailure(source) {
        const entry = this.entries.get(source) ?? { consecutiveFailures: 0, lockedUntil: 0 };
        entry.consecutiveFailures += 1;
        if (entry.consecutiveFailures >= this.maxFailures) {
            entry.lockedUntil = this.now() + this.lockMs;
        }
        this.entries.set(source, entry);
    }
    recordSuccess(source) {
        this.entries.delete(source);
    }
}
