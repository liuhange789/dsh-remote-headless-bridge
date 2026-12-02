import { timingSafeEqual } from 'node:crypto';

export function extractBearerToken(authorizationHeader: unknown): string | null {
  if (typeof authorizationHeader !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader.trim());
  return match ? match[1] : null;
}

function safeTokenEquals(received: string | null, expected: string): boolean {
  if (received === null) return false;
  const a = Buffer.from(received, 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  const len = Math.max(a.length, b.length);
  const aPadded = Buffer.concat([a, Buffer.alloc(Math.max(0, len - a.length))]);
  const bPadded = Buffer.concat([b, Buffer.alloc(Math.max(0, len - b.length))]);
  return timingSafeEqual(aPadded, bPadded) && a.length === b.length;
}

export function verifyBearerToken(authorizationHeader: unknown, expectedToken: string): boolean {
  if (!expectedToken) return false;
  return safeTokenEquals(extractBearerToken(authorizationHeader), expectedToken);
}

interface LimiterEntry {
  consecutiveFailures: number;
  lockedUntil: number;
}

export interface RateLimiterOptions {
  maxFailures?: number;
  lockMs?: number;
  now?: () => number;
}

export class RateLimiter {
  private readonly maxFailures: number;
  private readonly lockMs: number;
  private readonly now: () => number;
  private readonly entries = new Map<string, LimiterEntry>();

  constructor(options: RateLimiterOptions = {}) {
    this.maxFailures = options.maxFailures ?? 10;
    this.lockMs = options.lockMs ?? 60_000;
    this.now = options.now ?? (() => Date.now());
  }

  check(source: string): { locked: boolean; retryAfterSeconds: number } {
    const entry = this.entries.get(source);
    if (!entry) return { locked: false, retryAfterSeconds: 0 };
    if (entry.lockedUntil > 0 && entry.lockedUntil > this.now()) {
      return { locked: true, retryAfterSeconds: Math.ceil((entry.lockedUntil - this.now()) / 1000) };
    }
    if (entry.lockedUntil !== 0 && entry.lockedUntil <= this.now()) {
      this.entries.delete(source);
    }
    return { locked: false, retryAfterSeconds: 0 };
  }

  recordFailure(source: string): void {
    const entry = this.entries.get(source) ?? { consecutiveFailures: 0, lockedUntil: 0 };
    entry.consecutiveFailures += 1;
    if (entry.consecutiveFailures >= this.maxFailures) {
      entry.lockedUntil = this.now() + this.lockMs;
    }
    this.entries.set(source, entry);
  }

  recordSuccess(source: string): void {
    this.entries.delete(source);
  }
}