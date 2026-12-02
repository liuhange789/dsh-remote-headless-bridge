import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { HostSessionRunner } from './sessionRunner.js';
function killTree(child) {
    if (child.pid === undefined || child.killed)
        return;
    if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    }
    else {
        try {
            child.kill('SIGTERM');
        }
        catch {
            // child already gone
        }
        const grace = setTimeout(() => {
            try {
                child.kill('SIGKILL');
            }
            catch {
                // child already gone
            }
        }, 2_000);
        grace.unref();
    }
}
export class ChildProcessSessionRunner {
    dshBin;
    constructor(dshBin) {
        this.dshBin = dshBin;
    }
    async run(input, abortSignal) {
        const sessionId = randomUUID();
        let child;
        try {
            child = spawn(this.dshBin, ['--print', '--', input.prompt], {
                windowsHide: true,
                stdio: ['ignore', 'pipe', 'pipe'],
            });
        }
        catch (err) {
            return {
                ok: false,
                code: 'internal_error',
                message: `Failed to launch DSH binary "${this.dshBin}": ${err.message}`,
                sessionId,
            };
        }
        const stdoutChunks = [];
        child.stdout?.on('data', (chunk) => stdoutChunks.push(chunk));
        const stderrText = [];
        child.stderr?.on('data', (chunk) => stderrText.push(chunk.toString('utf-8')));
        let aborted = false;
        const onAbort = () => {
            aborted = true;
            killTree(child);
        };
        abortSignal.addEventListener('abort', onAbort, { once: true });
        let timedOut = false;
        const exitPromise = new Promise((resolve) => {
            child.once('exit', (code) => resolve(code));
        });
        const timeoutPromise = new Promise((resolve) => {
            const timer = setTimeout(() => {
                timedOut = true;
                killTree(child);
                resolve('timeout');
            }, input.timeoutMs);
            timer.unref();
        });
        const spawnErrorPromise = new Promise((resolve) => {
            child.once('error', () => resolve('spawn-error'));
        });
        const winner = await Promise.race([
            exitPromise.then((code) => ({ kind: 'exit', code })),
            timeoutPromise.then((k) => ({ kind: k })),
            spawnErrorPromise.then((k) => ({ kind: k })),
        ]);
        abortSignal.removeEventListener('abort', onAbort);
        if (winner.kind === 'timeout') {
            return { ok: false, code: 'timeout', sessionId };
        }
        if (winner.kind === 'spawn-error') {
            return {
                ok: false,
                code: 'internal_error',
                message: `DSH binary "${this.dshBin}" not found or failed to launch. Set DSH_BRIDGE_DSH_BIN to the full path of the DSH CLI.`,
                sessionId,
            };
        }
        if (aborted) {
            return {
                ok: false,
                code: 'internal_error',
                message: 'Session aborted by shutdown coordinator.',
                sessionId,
            };
        }
        if (winner.code !== 0) {
            const stderrTail = stderrText.join('').trim().slice(-500);
            return {
                ok: false,
                code: 'internal_error',
                message: `DSH process exited with code ${winner.code}.${stderrTail ? ` stderr: ${stderrTail}` : ''}`,
                sessionId,
            };
        }
        const output = Buffer.concat(stdoutChunks).toString('utf-8').trim();
        return { ok: true, outcome: { output, toolCalls: 0, sessionId } };
    }
    async terminate(_sessionId) {
        return true;
    }
}
export function createSessionRunner(env, log, hostSessionApi) {
    if (hostSessionApi && typeof hostSessionApi.createSession === 'function') {
        return new HostSessionRunner(hostSessionApi, (sessionId) => {
            log('error', '[headless-bridge] session terminate not confirmed within 5s, marking as leak candidate', { sessionId });
        });
    }
    const dshBin = env.DSH_BRIDGE_DSH_BIN && env.DSH_BRIDGE_DSH_BIN !== '' ? env.DSH_BRIDGE_DSH_BIN : 'dsh';
    return new ChildProcessSessionRunner(dshBin);
}
