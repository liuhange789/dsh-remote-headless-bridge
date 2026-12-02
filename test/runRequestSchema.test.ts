import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateRunRequest, MAX_PROMPT_CHARS } from '../src/runRequestSchema.ts';

function bodyOf(value: unknown): Buffer {
  return Buffer.from(JSON.stringify(value), 'utf-8');
}

describe('validateRunRequest', () => {
  it('accepts a valid request with prompt only and applies the default timeout', () => {
    const result = validateRunRequest(bodyOf({ prompt: '帮我总结这段代码' }));
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.request.prompt, '帮我总结这段代码');
    assert.equal(result.request.timeoutMs, 120_000);
  });

  it('accepts mixed Chinese and English prompts with custom timeout', () => {
    const result = validateRunRequest(bodyOf({ prompt: 'review this 模块 and 总结', timeout: 30_000 }));
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.request.timeoutMs, 30_000);
  });

  it('rejects invalid JSON and points at the body', () => {
    const result = validateRunRequest(Buffer.from('{not json', 'utf-8'));
    assert.ok(!result.ok);
    if (result.ok) return;
    assert.ok(result.message.includes('not valid JSON'));
  });

  it('rejects a missing prompt', () => {
    const result = validateRunRequest(bodyOf({}));
    assert.ok(!result.ok);
    if (result.ok) return;
    assert.ok(result.message.includes('prompt'));
  });

  it('rejects a whitespace-only prompt', () => {
    const result = validateRunRequest(bodyOf({ prompt: '   \n\t  ' }));
    assert.ok(!result.ok);
    if (result.ok) return;
    assert.ok(result.message.includes('whitespace'));
  });

  it('rejects a prompt exceeding the character limit', () => {
    const result = validateRunRequest(bodyOf({ prompt: 'a'.repeat(MAX_PROMPT_CHARS + 1) }));
    assert.ok(!result.ok);
    if (result.ok) return;
    assert.ok(result.message.includes('prompt'));
  });

  it('rejects a timeout below the minimum and states the valid range', () => {
    const result = validateRunRequest(bodyOf({ prompt: 'hi', timeout: 5_000 }));
    assert.ok(!result.ok);
    if (result.ok) return;
    assert.ok(result.message.includes('10000'));
    assert.ok(result.message.includes('600000'));
  });

  it('rejects a timeout above the maximum', () => {
    const result = validateRunRequest(bodyOf({ prompt: 'hi', timeout: 700_000 }));
    assert.ok(!result.ok);
  });

  it('rejects a non-integer timeout', () => {
    const result = validateRunRequest(bodyOf({ prompt: 'hi', timeout: 12_000.5 }));
    assert.ok(!result.ok);
    if (result.ok) return;
    assert.ok(result.message.includes('integer'));
  });
});