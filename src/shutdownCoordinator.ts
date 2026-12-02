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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref();
  });
}

export function createShutdownCoordinator(deps: ShutdownDeps): { shutdown(): void } {
  let started = false;
  const drainTimeoutMs = deps.drainTimeoutMs ?? 30_000;

  return {
    shutdown() {
      if (started) return;
      started = true;
      deps.setDraining(true);

      void (async () => {
        try {
          await deps.server.close();
          const deadline = Date.now() + drainTimeoutMs;
          while (deps.registry.size > 0 && Date.now() < deadline) {
            await sleep(200);
          }
          deps.registry.terminateAll();
          deps.log('info', '[headless-bridge] server closed');
        } catch (err) {
          deps.registry.terminateAll();
          deps.log('error', '[headless-bridge] error during shutdown', { error: (err as Error).message });
        } finally {
          deps.server.unref();
        }
      })();
    },
  };
}