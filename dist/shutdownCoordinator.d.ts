import type { HttpServerHandle } from './httpServer.js';
import type { SessionRegistry } from './sessionRegistry.js';
import type { LogFn } from './types.js';
export interface ShutdownDeps {
    server: HttpServerHandle;
    registry: SessionRegistry;
    log: LogFn;
    setDraining: (value: boolean) => void;
    drainTimeoutMs?: number;
}
export declare function createShutdownCoordinator(deps: ShutdownDeps): {
    shutdown(): void;
};
