export declare function extractBearerToken(authorizationHeader: unknown): string | null;
export declare function verifyBearerToken(authorizationHeader: unknown, expectedToken: string): boolean;
export interface RateLimiterOptions {
    maxFailures?: number;
    lockMs?: number;
    now?: () => number;
}
export declare class RateLimiter {
    private readonly maxFailures;
    private readonly lockMs;
    private readonly now;
    private readonly entries;
    constructor(options?: RateLimiterOptions);
    check(source: string): {
        locked: boolean;
        retryAfterSeconds: number;
    };
    recordFailure(source: string): void;
    recordSuccess(source: string): void;
}
