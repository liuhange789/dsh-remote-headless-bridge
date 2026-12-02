import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { apply } from '../src/index.ts';
import type { DshHostContext, Disposer } from '../src/types.ts';

const KEYS = ['DSH_BRIDGE_PORT', 'DSH_BRIDGE_HOST', 'DSH_BRIDGE_TOKEN', 'DSH_BRIDGE_MAX_CONCURRENT'];
const saved: Record<string, string | undefined> = {};
for (const key of KEYS) saved[key] = process.env[key];

function makeCtx(): DshHostContext & { logs: Array<{ level: string; message: string; fields?: Record<string, unknown> }> } {
  const logs: Array<{ level: string; message: string; fields?: Record<string, unknown> }> = [];
  return {
    logs,
    log(level, message, fields) {
      logs.push({ level, message, fields });
    },
    on() {
      return () => {};
    },
    effect<T>(fn: () => T): T {
      return fn();
    },
  };
}

function httpGetJson(url: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = get(url, (res) => {
      let text = '';
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => { resolve({ status: res.statusCode ?? 0, body: text }); });
    });
    req.on('error', (err) => reject(err));
    req.end();
  });
}

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('plugin lifecycle', () => {
  it('exports the DSH plugin contract (name / inject / apply)', async () => {
    const mod = await import('../src/index.ts');
    assert.equal(mod.name, 'dsh-remote-headless-bridge');
    assert.ok(Array.isArray(mod.inject));
    assert.equal(typeof mod.apply, 'function');
  });

  it('refuses to start with an insecure config and returns a no-op disposer without throwing', () => {
    process.env.DSH_BRIDGE_HOST = '0.0.0.0';
    delete process.env.DSH_BRIDGE_TOKEN;
    process.env.DSH_BRIDGE_PORT = '17666';

    const ctx = makeCtx();
    let disposer: Disposer = () => {};
    assert.doesNotThrow(() => {
      disposer = apply(ctx);
    });
    assert.equal(typeof disposer, 'function');
    assert.doesNotThrow(() => disposer());

    const errorLogs = ctx.logs.filter((entry) => entry.level === 'error');
    assert.ok(errorLogs.length >= 1);
    assert.ok(errorLogs[0].message.includes('refusing to start'));
    const guidance = String(errorLogs[0].fields?.guidance ?? '');
    assert.ok(guidance.includes('DSH_BRIDGE_TOKEN'));
  });

  it('starts on a loopback port, logs readiness, and releases the port after dispose', async () => {
    const port = 18666 + Math.floor(Math.random() * 1000);
    process.env.DSH_BRIDGE_HOST = '127.0.0.1';
    process.env.DSH_BRIDGE_TOKEN = 'lifecycle-test-token-0123456789';
    process.env.DSH_BRIDGE_PORT = String(port);

    const ctx = makeCtx();
    const disposer = apply(ctx);

    await new Promise((resolve) => setTimeout(resolve, 300));
    const readyLogs = ctx.logs.filter((entry) => entry.message.includes('listening'));
    assert.equal(readyLogs.length, 1);
    assert.ok(readyLogs[0].fields?.port === port);

    disposer();
    await new Promise((resolve) => setTimeout(resolve, 800));

    const relisten = await new Promise<boolean>((resolve) => {
      const probe = createServer((req, res) => { res.end('probe'); });
      probe.once('listening', () => {
        probe.closeIdleConnections();
        probe.close(() => resolve(true));
      });
      probe.once('error', () => resolve(false));
      probe.listen(port, '127.0.0.1');
    });
    assert.equal(relisten, true, 'port should be released after dispose');
  });
});