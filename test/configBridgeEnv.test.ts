import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolveBridgeConfig } from '../src/configBridgeEnv.ts';

const KEYS = ['DSH_BRIDGE_PORT', 'DSH_BRIDGE_HOST', 'DSH_BRIDGE_TOKEN', 'DSH_BRIDGE_MAX_CONCURRENT'];

const saved: Record<string, string | undefined> = {};
for (const key of KEYS) saved[key] = process.env[key];

describe('resolveBridgeConfig', () => {
  afterEach(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  it('falls back to defaults when no env vars are set', () => {
    for (const key of KEYS) delete process.env[key];
    const result = resolveBridgeConfig(process.env);
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.config.port, 7666);
    assert.equal(result.config.host, '127.0.0.1');
    assert.equal(result.config.token, '');
    assert.equal(result.config.tokenConfigured, false);
    assert.equal(result.config.maxConcurrent, 3);
  });

  it('rejects port out of range', () => {
    process.env.DSH_BRIDGE_PORT = '99999';
    const result = resolveBridgeConfig(process.env);
    assert.ok(!result.ok);
    if (result.ok) return;
    assert.equal(result.reason, 'invalid_port');
    assert.ok(result.guidance.includes('DSH_BRIDGE_PORT'));
  });

  it('rejects non-integer port', () => {
    process.env.DSH_BRIDGE_PORT = 'not-a-number';
    const result = resolveBridgeConfig(process.env);
    assert.ok(!result.ok);
  });

  it('rejects max concurrent out of range', () => {
    process.env.DSH_BRIDGE_MAX_CONCURRENT = '100';
    const result = resolveBridgeConfig(process.env);
    assert.ok(!result.ok);
    if (result.ok) return;
    assert.equal(result.reason, 'invalid_max_concurrent');
  });

  it('refuses non-loopback binding with missing token', () => {
    process.env.DSH_BRIDGE_HOST = '0.0.0.0';
    delete process.env.DSH_BRIDGE_TOKEN;
    const result = resolveBridgeConfig(process.env);
    assert.ok(!result.ok);
    if (result.ok) return;
    assert.equal(result.reason, 'insecure_binding');
    assert.ok(result.guidance.includes('DSH_BRIDGE_TOKEN'));
  });

  it('refuses non-loopback binding with built-in default token', () => {
    process.env.DSH_BRIDGE_HOST = '0.0.0.0';
    process.env.DSH_BRIDGE_TOKEN = 'dsh-bridge-default';
    const result = resolveBridgeConfig(process.env);
    assert.ok(!result.ok);
    if (result.ok) return;
    assert.equal(result.reason, 'insecure_binding');
  });

  it('accepts non-loopback binding with a strong token and emits a warning', () => {
    process.env.DSH_BRIDGE_HOST = '0.0.0.0';
    process.env.DSH_BRIDGE_TOKEN = 'a-strong-token-0123456789abcdef';
    const result = resolveBridgeConfig(process.env);
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.notEqual(result.config.insecureWarning, null);
    assert.equal(result.config.loopbackOnly, false);
  });

  it('allows loopback binding without token', () => {
    process.env.DSH_BRIDGE_HOST = '127.0.0.1';
    delete process.env.DSH_BRIDGE_TOKEN;
    const result = resolveBridgeConfig(process.env);
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.config.insecureWarning, null);
  });

  it('passes through non-ASCII token values verbatim', () => {
    const unicodeToken = '令牌-测试-值-0123456789';
    process.env.DSH_BRIDGE_HOST = '0.0.0.0';
    process.env.DSH_BRIDGE_TOKEN = unicodeToken;
    const result = resolveBridgeConfig(process.env);
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.config.token, unicodeToken);
  });
});