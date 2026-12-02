import type { IncomingMessage } from 'node:http';

export const MAX_BODY_BYTES = 1024 * 1024;

export type BodyReadResult =
  | { ok: true; body: Buffer }
  | { ok: false; code: 'request_too_large'; message: string }
  | { ok: false; code: 'invalid_request'; message: string };

export function readBody(req: IncomingMessage): Promise<BodyReadResult> {
  const declaredLength = Number.parseInt(String(req.headers['content-length'] ?? ''), 10);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    req.destroy();
    return Promise.resolve({
      ok: false,
      code: 'request_too_large',
      message: `Request body exceeds the 1MB limit (Content-Length: ${declaredLength}).`,
    });
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    const finish = (result: BodyReadResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.destroy();
        finish({
          ok: false,
          code: 'request_too_large',
          message: 'Request body exceeds the 1MB limit while streaming.',
        });
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      finish({ ok: true, body: Buffer.concat(chunks) });
    });

    req.on('error', (err: Error) => {
      finish({ ok: false, code: 'invalid_request', message: `Failed to read request body: ${err.message}` });
    });

    req.on('close', () => {
      finish({ ok: false, code: 'invalid_request', message: 'Request connection closed before body completed.' });
    });
  });
}