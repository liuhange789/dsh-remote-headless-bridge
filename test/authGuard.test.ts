import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractBearerToken, verifyBearerToken } from '../src/authGuard.ts';

describe('extractBearerToken', () => {
  it('extracts token from a valid Bearer header', () => {
    assert.equal(extractBearerToken('Bearer abc123'), 'abc123');
  });

  it('returns null for missing header', () => {
    assert.equal(extractBearerToken(undefined), null);
  });

  it('returns null for non-string header', () => {
    assert.equal(extractBearerToken(12345 as unknown), null);
  });

  it('returns null for non-Bearer format', () => {
    assert.equal(extractBearerToken('Basic abc123'), null);
    assert.equal(extractBearerToken('bearer'), null);
  });

  it('returns null for empty header', () => {
    assert.equal(extractBearerToken(''), null);
  });
});

describe('verifyBearerToken', () => {
  const expected = 'correct-token-value-0123456789';

  it('accepts the correct token', () => {
    assert.equal(verifyBearerToken(`Bearer ${expected}`, expected), true);
  });

  it('rejects missing, malformed and mismatched tokens', () => {
    assert.equal(verifyBearerToken(undefined, expected), false);
    assert.equal(verifyBearerToken('Basic nope', expected), false);
    assert.equal(verifyBearerToken('Bearer wrong-token-value-xxxxxxxxx', expected), false);
    assert.equal(verifyBearerToken('Bearer short', expected), false);
    assert.equal(verifyBearerToken(`Bearer ${expected}extra`, expected), false);
  });

  it('rejects when expected token is empty', () => {
    assert.equal(verifyBearerToken('Bearer anything', ''), false);
  });

  it('spends comparable time for equal-length correct and incorrect tokens', () => {
    const wrong = 'x' + expected.slice(0, expected.length - 1);
    assert.equal(wrong.length, expected.length);

    const rounds = 100;
    const measure = (token: string): number => {
      const start = performance.now();
      for (let i = 0; i < rounds; i += 1) {
        verifyBearerToken(`Bearer ${token}`, expected);
      }
      return performance.now() - start;
    };
    const correctTime = measure(expected);
    const wrongTime = measure(wrong);
    assert.ok(Math.abs(correctTime - wrongTime) < 100);
  });
});