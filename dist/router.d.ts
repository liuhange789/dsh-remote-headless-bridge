import type { IncomingMessage, ServerResponse } from 'node:http';
import { RateLimiter } from './authGuard.js';
import { SessionRegistry } from './sessionRegistry.js';
import { AuditLogger } from './auditLogger.js';
import type { BridgeConfig } from './configBridgeEnv.js';
import type { LogFn, SessionRunner } from './types.js';
export interface RouterDeps {
    config: BridgeConfig;
    runner: SessionRunner;
    registry: SessionRegistry;
    rateLimiter: RateLimiter;
    audit: AuditLogger;
    log: LogFn;
    isDraining: () => boolean;
    startedAt: number;
}
export declare function createRequestHandler(deps: RouterDeps): (req: IncomingMessage, res: ServerResponse) => void;
