import { resolveBridgeConfig } from './configBridgeEnv.js';
import { RateLimiter } from './authGuard.js';
import { SessionRegistry } from './sessionRegistry.js';
import { AuditLogger } from './auditLogger.js';
import { createSessionRunner } from './childProcessRunner.js';
import { createHttpServer } from './httpServer.js';
import { createRequestHandler } from './router.js';
import { createShutdownCoordinator } from './shutdownCoordinator.js';
import type { Disposer, DshHostContext, HostSessionApi, LogFn } from './types.js';
import { createLog } from './types.js';

export const name = 'dsh-remote-headless-bridge' as const;
export const inject = ['logger'] as const;

const noopDisposer: Disposer = () => {};

export function apply(ctx: DshHostContext): Disposer {
  let log: LogFn = (level, message, fields) => {
    console[level === 'debug' ? 'log' : level](`[headless-bridge] ${message}`, fields ?? '');
  };

  try {
    log = createLog(ctx);

    const resolved = resolveBridgeConfig(process.env);
    if (!resolved.ok) {
      log('error', `[headless-bridge] refusing to start: ${resolved.reason}`, { guidance: resolved.guidance });
      return noopDisposer;
    }

    const config = resolved.config;
    if (config.insecureWarning) {
      log('warn', `[headless-bridge] ${config.insecureWarning}`);
    }

    let draining = false;
    const registry = new SessionRegistry(config.maxConcurrent);
    const rateLimiter = new RateLimiter();
    const audit = new AuditLogger(log);
    const hostSessionApi = (ctx as { agents?: HostSessionApi }).agents;
    const runner = createSessionRunner(process.env, log, hostSessionApi);

    const handler = createRequestHandler({
      config,
      runner,
      registry,
      rateLimiter,
      audit,
      log,
      isDraining: () => draining,
      startedAt: Date.now(),
    });

    const server = createHttpServer(handler);
    const coordinator = createShutdownCoordinator({
      server,
      registry,
      log,
      setDraining: (value: boolean) => {
        draining = value;
      },
    });

    void server
      .listen(config.host, config.port)
      .then((address) => {
        log('info', `[headless-bridge] HTTP API listening on ${address.host}:${address.port}`, {
          host: address.host,
          port: address.port,
          maxConcurrent: config.maxConcurrent,
        });
      })
      .catch((err: Error) => {
        log('error', `[headless-bridge] failed to start HTTP server: ${err.message}`);
      });

    return () => coordinator.shutdown();
  } catch (err) {
    try {
      log('error', `[headless-bridge] unexpected error during startup: ${(err as Error).message}`, {
        stack: (err as Error).stack,
      });
    } catch {
      // never throw out of apply
    }
    return noopDisposer;
  }
}

export default apply;