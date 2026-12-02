import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SessionRegistry } from '../src/sessionRegistry.ts';

function makeSession(id: string) {
  return {
    sessionId: id,
    startedAt: Date.now(),
    timeoutAt: Date.now() + 60_000,
    abortController: new AbortController(),
  };
}

describe('SessionRegistry', () => {
  it('rejects acquisition immediately once the concurrency limit is reached', () => {
    const registry = new SessionRegistry(1);
    assert.equal(registry.tryAcquire(), true);
    assert.equal(registry.tryAcquire(), false);
  });

  it('allows acquisition again after release', () => {
    const registry = new SessionRegistry(1);
    registry.tryAcquire();
    const session = makeSession('s1');
    registry.register(session);
    registry.unregister('s1');
    assert.equal(registry.tryAcquire(), true);
  });

  it('terminates all sessions and clears the registry', () => {
    const registry = new SessionRegistry(3);
    registry.tryAcquire();
    const s1 = makeSession('s1');
    const s2 = makeSession('s2');
    registry.register(s1);
    registry.register(s2);

    registry.terminateAll();

    assert.equal(registry.size, 0);
    assert.equal(s1.abortController.signal.aborted, true);
    assert.equal(s2.abortController.signal.aborted, true);
    assert.equal(registry.tryAcquire(), true);
  });
});