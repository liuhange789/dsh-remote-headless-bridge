import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildErrorBody, ErrorCode, httpStatusFor } from './errors.js';
import { verifyBearerToken, RateLimiter } from './authGuard.js';
import { readBody } from './bodyReader.js';
import { validateRunRequest } from './runRequestSchema.js';
import { SessionRegistry } from './sessionRegistry.js';
import { AuditLogger } from './auditLogger.js';
import type { BridgeConfig } from './configBridgeEnv.js';
import type { LogFn, SessionRunner } from './types.js';
import { randomUUID } from 'node:crypto';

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

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(payload);
}

function sendError(res: ServerResponse, code: ErrorCode, message?: string): number {
  const status = httpStatusFor(code);
  sendJson(res, status, buildErrorBody(code, message));
  return status;
}

function clientSource(req: IncomingMessage): string {
  return req.socket.remoteAddress ?? 'unknown';
}

function requestPath(req: IncomingMessage): string {
  const url = req.url ?? '/';
  const queryIndex = url.indexOf('?');
  return queryIndex >= 0 ? url.slice(0, queryIndex) : url;
}

export function createRequestHandler(deps: RouterDeps): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    void handleRequest(deps, req, res);
  };
}

async function handleRequest(deps: RouterDeps, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const source = clientSource(req);
  const path = requestPath(req);
  const method = req.method ?? 'GET';

  try {
    if (method === 'GET' && path === '/health') {
      const status = deps.isDraining() ? 503 : 200;
      sendJson(res, status, {
        status: deps.isDraining() ? 'shutting_down' : 'ok',
        uptimeSeconds: Math.floor((Date.now() - deps.startedAt) / 1000),
      });
      deps.audit.record({
        source,
        method,
        path,
        statusCode: status,
        timestamp: deps.audit.nowIso(),
      });
      return;
    }

    if (method === 'POST' && path === '/v1/run') {
      await handleRun(deps, req, res, source, method, path);
      return;
    }

    const status = sendError(res, ErrorCode.NotFound, `No route for ${method} ${path}. Available: POST /v1/run, GET /health.`);
    deps.audit.record({ source, method, path, statusCode: status, timestamp: deps.audit.nowIso() });
  } catch (err) {
    deps.log('error', '[headless-bridge] unhandled request error', { error: (err as Error).message, stack: (err as Error).stack });
    if (!res.headersSent) {
      const status = sendError(res, ErrorCode.InternalError, 'Internal error.');
      deps.audit.record({ source, method, path, statusCode: status, timestamp: deps.audit.nowIso() });
    } else {
      res.end();
    }
  }
}

async function handleRun(
  deps: RouterDeps,
  req: IncomingMessage,
  res: ServerResponse,
  source: string,
  method: string,
  path: string,
): Promise<void> {
  if (deps.isDraining()) {
    const status = sendError(res, ErrorCode.ShuttingDown, 'Server is shutting down, no new sessions are accepted.');
    deps.audit.record({ source, method, path, statusCode: status, timestamp: deps.audit.nowIso() });
    return;
  }

  const limit = deps.rateLimiter.check(source);
  if (limit.locked) {
    const status = sendError(res, ErrorCode.RateLimited, `Too many failed attempts. Retry after ${limit.retryAfterSeconds}s.`);
    deps.audit.record({ source, method, path, statusCode: status, timestamp: deps.audit.nowIso() });
    return;
  }

  if (!deps.config.tokenConfigured || !verifyBearerToken(req.headers.authorization, deps.config.token)) {
    deps.rateLimiter.recordFailure(source);
    const status = sendError(res, ErrorCode.Unauthorized, 'Missing or invalid Bearer token.');
    deps.audit.record({ source, method, path, statusCode: status, timestamp: deps.audit.nowIso() });
    return;
  }
  deps.rateLimiter.recordSuccess(source);

  const bodyResult = await readBody(req);
  if (!bodyResult.ok) {
    const status = sendError(
      res,
      bodyResult.code === 'request_too_large' ? ErrorCode.RequestTooLarge : ErrorCode.InvalidRequest,
      bodyResult.message,
    );
    deps.audit.record({ source, method, path, statusCode: status, timestamp: deps.audit.nowIso() });
    return;
  }

  const validation = validateRunRequest(bodyResult.body);
  if (!validation.ok) {
    const status = sendError(res, ErrorCode.InvalidRequest, validation.message);
    deps.audit.record({ source, method, path, statusCode: status, timestamp: deps.audit.nowIso() });
    return;
  }

  if (!deps.registry.tryAcquire()) {
    const status = sendError(res, ErrorCode.SessionLimit, `Concurrency limit reached (${deps.config.maxConcurrent}). Retry later.`);
    deps.audit.record({ source, method, path, statusCode: status, timestamp: deps.audit.nowIso() });
    return;
  }

  const sessionId = randomUUID();
  const abortController = new AbortController();
  deps.registry.register({
    sessionId,
    startedAt: Date.now(),
    timeoutAt: Date.now() + validation.request.timeoutMs,
    abortController,
  });

  try {
    const result = await deps.runner.run(
      { prompt: validation.request.prompt, timeoutMs: validation.request.timeoutMs },
      abortController.signal,
    );

    if (result.ok) {
      sendJson(res, 200, {
        output: result.outcome.output,
        toolCalls: result.outcome.toolCalls,
        sessionId: result.outcome.sessionId,
      });
      deps.audit.record({ source, method, path, statusCode: 200, timestamp: deps.audit.nowIso(), sessionId: result.outcome.sessionId });
      return;
    }

    if (result.code === 'timeout') {
      const status = sendError(res, ErrorCode.Timeout, `Session timed out after ${validation.request.timeoutMs}ms. The session was terminated.`);
      deps.audit.record({ source, method, path, statusCode: status, timestamp: deps.audit.nowIso(), sessionId: result.sessionId });
      return;
    }

    const status = sendError(res, ErrorCode.InternalError, result.message);
    deps.audit.record({ source, method, path, statusCode: status, timestamp: deps.audit.nowIso(), sessionId: result.sessionId });
  } finally {
    deps.registry.unregister(sessionId);
  }
}