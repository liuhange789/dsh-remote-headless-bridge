import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { RateLimiter } from '../src/authGuard.ts';
import { SessionRegistry } from '../src/sessionRegistry.ts';
import { createRequestHandler, type RouterDeps } from '../src/router.ts';
import type { BridgeConfig } from '../src/configBridgeEnv.ts';
import type { LogFn, SessionRunner } from '../src/types.ts';

const TOKEN = 'integration-test-token-0123456789';

interface CapturedAudit {
  source: string;
  method: string;
  path: string;
  statusCode: number;
  timestamp: string;
  sessionId?: string;
}

interface ResState {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  ended: boolean;
  headersSent: boolean;
}

interface Harness {
  deps: RouterDeps;
  auditRecords: CapturedAudit[];
  logLines: Array<{ level: string; message: string; fields?: Record<string, unknown> }>;
  setDraining(value: boolean): void;
  request(
    method: string,
    url: string,
    options?: { headers?: Record<string, string>; body?: string | Buffer; contentLength?: number },
  ): Promise<{ status: number; body: unknown; contentType: string; state: ResState }>;
}

function makeConfig(overrides: Partial<BridgeConfig> = {}): BridgeConfig {
  return {
    port: 0,
    host: '127.0.0.1',
    token: TOKEN,
    tokenConfigured: true,
    maxConcurrent: 1,
    loopbackOnly: true,
    insecureWarning: null,
    ...overrides,
  };
}

function makeMockRunner(): SessionRunner {
  return {
    async run(input) {
      return {
        ok: true,
        outcome: { output: `会话输出（中文）：${input.prompt}`, toolCalls: 2, sessionId: 'mock-session-1' },
      };
    },
    async terminate() {
      return true;
    },
  };
}

function makeReq(
  method: string,
  url: string,
  options?: { headers?: Record<string, string>; body?: string | Buffer; contentLength?: number },
): IncomingMessage {
  const headers: Record<string, string> = { ...(options?.headers ?? {}) };
  if (options?.body !== undefined) {
    const len = Buffer.isBuffer(options.body) ? options.body.length : Buffer.byteLength(options.body);
    headers['content-length'] = String(options.contentLength ?? len);
  }
  const stream = new Readable({ read() {} }) as Readable & {
    method: string;
    url: string;
    headers: Record<string, string | string[] | undefined>;
    socket: { remoteAddress: string };
  };
  stream.method = method;
  stream.url = url;
  stream.headers = headers;
  stream.socket = { remoteAddress: '192.0.2.9' };
  const req = stream as unknown as IncomingMessage;
  if (options?.body !== undefined) {
    stream.push(options.body);
  }
  stream.push(null);
  return req;
}

function makeRes(): { res: ServerResponse; state: ResState } {
  const state: ResState = {
    statusCode: 0,
    headers: {},
    body: '',
    ended: false,
    headersSent: false,
  };
  const res = {
    writeHead(code: number, headers?: Record<string, string>) {
      state.statusCode = code;
      Object.assign(state.headers, headers ?? {});
      state.headersSent = true;
    },
    setHeader(name: string, value: string) {
      state.headers[name] = value;
    },
    end(data?: string | Buffer) {
      if (data !== undefined) {
        state.body += Buffer.isBuffer(data) ? data.toString('utf-8') : data;
      }
      state.ended = true;
    },
    get headersSent() {
      return state.headersSent;
    },
  };
  return { res: res as unknown as ServerResponse, state };
}

function startHarness(config: BridgeConfig, runner: SessionRunner): Harness {
  const auditRecords: CapturedAudit[] = [];
  const logLines: Array<{ level: string; message: string; fields?: Record<string, unknown> }> = [];
  const log: LogFn = (level, message, fields) => {
    logLines.push({ level, message, fields });
  };

  let draining = false;
  const deps: RouterDeps = {
    config,
    runner,
    registry: new SessionRegistry(config.maxConcurrent),
    rateLimiter: new RateLimiter(),
    audit: {
      record(entry: CapturedAudit) {
        auditRecords.push(entry);
      },
      nowIso() {
        return new Date().toISOString();
      },
    } as unknown as RouterDeps['audit'],
    log,
    isDraining: () => draining,
    startedAt: Date.now(),
  };

  const handler = createRequestHandler(deps);

  const request = async (
    method: string,
    url: string,
    options?: { headers?: Record<string, string>; body?: string | Buffer; contentLength?: number },
  ) => {
    const req = makeReq(method, url, options);
    const { res, state } = makeRes();
    const done = new Promise<void>((resolve) => {
      const probe = res as unknown as { end: (data?: string | Buffer) => void };
      const originalEnd = probe.end.bind(probe);
      probe.end = (data?: string | Buffer) => {
        originalEnd(data);
        resolve();
      };
    });
    handler(req, res);
    await done;
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(state.body === '' ? 'null' : state.body);
    } catch {
      parsed = state.body;
    }
    return {
      status: state.statusCode,
      body: parsed,
      contentType: state.headers['content-type'] ?? state.headers['Content-Type'] ?? '',
      state,
    };
  };

  return { deps, auditRecords, logLines, setDraining: (value: boolean) => { draining = value; }, request };
}

describe('HTTP router (handler-level, no real sockets)', () => {
  it('returns 200 with output, toolCalls and sessionId on the success path', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    const res = await harness.request('POST', '/v1/run', {
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ prompt: '总结这段会议纪要' }),
    });
    assert.equal(res.status, 200);
    const body = res.body as { output: string; toolCalls: number; sessionId: string };
    assert.equal(body.output, '会话输出（中文）：总结这段会议纪要');
    assert.equal(body.toolCalls, 2);
    assert.equal(body.sessionId, 'mock-session-1');
    assert.ok(res.contentType.includes('charset=utf-8'));
  });

  it('responds 401 within 100ms for a wrong token', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    const start = performance.now();
    const res = await harness.request('POST', '/v1/run', {
      headers: { authorization: 'Bearer wrong-token-value-xxxxxxxxx' },
      body: JSON.stringify({ prompt: 'hi' }),
    });
    const elapsed = performance.now() - start;
    assert.equal(res.status, 401);
    assert.equal((res.body as { error: string }).error, 'unauthorized');
    assert.ok(elapsed < 100, `401 took ${elapsed}ms`);
  });

  it('responds 401 for a missing token', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    const res = await harness.request('POST', '/v1/run', {
      body: JSON.stringify({ prompt: 'hi' }),
    });
    assert.equal(res.status, 401);
  });

  it('responds 404 for an unknown path', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    const res = await harness.request('POST', '/v1/unknown', {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    assert.equal(res.status, 404);
    assert.equal((res.body as { error: string }).error, 'not_found');
  });

  it('responds 400 for invalid JSON', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    const res = await harness.request('POST', '/v1/run', {
      headers: { authorization: `Bearer ${TOKEN}` },
      body: '{not-json',
    });
    assert.equal(res.status, 400);
    assert.equal((res.body as { error: string }).error, 'invalid_request');
  });

  it('responds 400 for a missing prompt', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    const res = await harness.request('POST', '/v1/run', {
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ timeout: 30_000 }),
    });
    assert.equal(res.status, 400);
    assert.equal((res.body as { error: string }).error, 'invalid_request');
  });

  it('responds 413 for a payload over 1MB via Content-Length precheck', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    const res = await harness.request('POST', '/v1/run', {
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ prompt: 'a'.repeat(1024 * 1024 + 100) }),
    });
    assert.equal(res.status, 413);
    assert.equal((res.body as { error: string }).error, 'request_too_large');
  });

  it('responds 413 when the streamed body exceeds the limit during read', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    const huge = Buffer.alloc(1024 * 1024 + 100, 0x61);
    const res = await harness.request('POST', '/v1/run', {
      headers: { authorization: `Bearer ${TOKEN}` },
      body: huge,
      contentLength: 0,
    });
    assert.equal(res.status, 413);
  });

  it('rejects the second concurrent request immediately with session_limit at maxConcurrent=1', async () => {
    let releaseSlow: () => void = () => {};
    const slowGate = new Promise<void>((resolve) => {
      releaseSlow = resolve;
    });
    const slowRunner: SessionRunner = {
      async run(input) {
        await slowGate;
        return { ok: true, outcome: { output: input.prompt, toolCalls: 0, sessionId: 'slow' } };
      },
      async terminate() {
        return true;
      },
    };
    const harness = startHarness(makeConfig({ maxConcurrent: 1 }), slowRunner);

    const first = harness.request('POST', '/v1/run', {
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ prompt: 'first', timeout: 10_000 }),
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    const second = await harness.request('POST', '/v1/run', {
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ prompt: 'second', timeout: 10_000 }),
    });
    assert.equal(second.status, 200);
    assert.equal((second.body as { error: string }).error, 'session_limit');

    releaseSlow();
    await first;
  });

  it('locks a source with 429 after 10 consecutive failed tokens', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());

    for (let i = 0; i < 10; i += 1) {
      const res = await harness.request('POST', '/v1/run', {
        headers: { authorization: 'Bearer wrong-token-value-xxxxxxxxx' },
        body: JSON.stringify({ prompt: 'hi' }),
      });
      assert.equal(res.status, 401);
    }

    const locked = await harness.request('POST', '/v1/run', {
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ prompt: 'hi' }),
    });
    assert.equal(locked.status, 429);
    assert.equal((locked.body as { error: string }).error, 'rate_limited');
  });

  it('records audit entries with the five fixed fields and no token/prompt leakage', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    await harness.request('POST', '/v1/run', {
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ prompt: '总结这段会议纪要' }),
    });

    assert.ok(harness.auditRecords.length >= 1);
    const record = harness.auditRecords[harness.auditRecords.length - 1];
    assert.ok(record.source !== undefined);
    assert.equal(record.method, 'POST');
    assert.equal(record.path, '/v1/run');
    assert.equal(record.statusCode, 200);
    assert.ok(record.timestamp !== undefined);

    const serialized = JSON.stringify(harness.auditRecords) + JSON.stringify(harness.logLines);
    assert.ok(!serialized.includes(TOKEN));
    assert.ok(!serialized.includes('总结这段会议纪要'));
  });

  it('exposes GET /health without auth and without sensitive fields', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    const res = await harness.request('GET', '/health');
    assert.equal(res.status, 200);
    const body = res.body as { status: string; uptimeSeconds: number };
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.uptimeSeconds, 'number');
    assert.ok(!JSON.stringify(body).includes(TOKEN));
  });

  it('returns 503 shutting_down on /v1/run and /health while draining', async () => {
    const harness = startHarness(makeConfig(), makeMockRunner());
    harness.setDraining(true);
    const runRes = await harness.request('POST', '/v1/run', {
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ prompt: 'hi' }),
    });
    assert.equal(runRes.status, 503);
    assert.equal((runRes.body as { error: string }).error, 'shutting_down');

    const healthRes = await harness.request('GET', '/health');
    assert.equal(healthRes.status, 503);
    assert.equal((healthRes.body as { status: string }).status, 'shutting_down');
  });
});