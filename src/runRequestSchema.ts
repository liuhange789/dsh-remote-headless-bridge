export const MAX_PROMPT_CHARS = 32768;
export const DEFAULT_TIMEOUT_MS = 120_000;
export const MIN_TIMEOUT_MS = 10_000;
export const MAX_TIMEOUT_MS = 600_000;

export interface RunRequest {
  prompt: string;
  timeoutMs: number;
}

export type RunRequestValidation =
  | { ok: true; request: RunRequest }
  | { ok: false; message: string };

export function validateRunRequest(rawBody: Buffer): RunRequestValidation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody.toString('utf-8'));
  } catch (err) {
    return {
      ok: false,
      message: `Request body is not valid JSON: ${(err as Error).message}. Field: <body>`,
    };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, message: 'Request body must be a JSON object with fields: prompt (string, required), timeout (number, optional).' };
  }

  const obj = parsed as Record<string, unknown>;

  if (typeof obj.prompt !== 'string') {
    return { ok: false, message: 'Field "prompt" is required and must be a string.' };
  }

  if (obj.prompt.trim().length === 0) {
    return { ok: false, message: 'Field "prompt" must not be empty or whitespace-only.' };
  }

  const byteLength = Buffer.byteLength(obj.prompt, 'utf-8');
  if (obj.prompt.length > MAX_PROMPT_CHARS || byteLength > MAX_PROMPT_CHARS * 4) {
    return { ok: false, message: `Field "prompt" exceeds the ${MAX_PROMPT_CHARS} character limit.` };
  }

  let timeoutMs = DEFAULT_TIMEOUT_MS;
  if (obj.timeout !== undefined) {
    if (typeof obj.timeout !== 'number' || !Number.isInteger(obj.timeout)) {
      return { ok: false, message: 'Field "timeout" must be an integer (milliseconds).' };
    }
    if (obj.timeout < MIN_TIMEOUT_MS || obj.timeout > MAX_TIMEOUT_MS) {
      return {
        ok: false,
        message: `Field "timeout" must be between ${MIN_TIMEOUT_MS} and ${MAX_TIMEOUT_MS} (milliseconds).`,
      };
    }
    timeoutMs = obj.timeout;
  }

  return { ok: true, request: { prompt: obj.prompt, timeoutMs } };
}