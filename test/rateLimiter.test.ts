import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RateLimiter } from '../src/authGuard.ts';

describe('RateLimiter', () => {
  it('locks a source after 10 consecutive failures', () => {
    let fakeNow = 1_000_000;
    const limiter = new RateLimiter({ now: () => fakeNow });

    for (let i = 0; i < 10; i += 1) {
      assert.equal(limiter.check('192.0.2.1').locked, false);
      limiter.recordFailure('192.0.2.1');
    }

    const result = limiter.check('192.0.2.1');
    assert.equal(result.locked, true);
    assert.equal(result.retryAfterSeconds, 60);
  });

  it('unlocks after the lock window expires', () => {
    let fakeNow = 1_000_000;
    const limiter = new RateLimiter({ now: () => fakeNow });

    for (let i = 0; i < 10; i += 1) limiter.recordFailure('192.0.2.1');
    assert.equal(limiter.check('192.0.2.1').locked, true);

    fakeNow += 60_001;
    assert.equal(limiter.check('192.0.2.1').locked, false);
  });

  it('resets the counter after a success', () => {
    let fakeNow = 1_000_000;
    const limiter = new RateLimiter({ now: () => fakeNow });

    for (let i = 0; i < 9; i += 1) limiter.recordFailure('192.0.2.1');
    limiter.recordSuccess('192.0.2.1');

    for (let i = 0; i < 9; i += 1) limiter.recordFailure('192.0.2.1');
    assert.equal(limiter.check('192.0.2.1').locked, false);

    limiter.recordFailure('192.0.2.1');
    assert.equal(limiter.check('192.0.2.1').locked, true);
  });

  it('does not let one source affect another', () => {
    let fakeNow = 1_000_000;
    const limiter = new RateLimiter({ now: () => fakeNow });

    for (let i = 0; i < 10; i += 1) limiter.recordFailure('192.0.2.1');
    assert.equal(limiter.check('192.0.2.1').locked, true);
    assert.equal(limiter.check('192.0.2.2').locked, false);
  });

  it('lazily reclaims expired entries', () => {
    let fakeNow = 1_000_000;
    const limiter = new RateLimiter({ now: () => fakeNow });

    for (let i = 0; i < 10; i += 1) limiter.recordFailure('192.0.2.1');
    fakeNow += 60_001;
    limiter.check('192.0.2.1');
    assert.equal(limiter.check('192.0.2.1').locked, false);
  });
});