function sleep(ms) {
    return new Promise((resolve) => {
        const timer = setTimeout(resolve, ms);
        timer.unref();
    });
}
export function createShutdownCoordinator(deps) {
    let started = false;
    const drainTimeoutMs = deps.drainTimeoutMs ?? 30_000;
    return {
        shutdown() {
            if (started)
                return;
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
                }
                catch (err) {
                    deps.registry.terminateAll();
                    deps.log('error', '[headless-bridge] error during shutdown', { error: err.message });
                }
                finally {
                    deps.server.unref();
                }
            })();
        },
    };
}
