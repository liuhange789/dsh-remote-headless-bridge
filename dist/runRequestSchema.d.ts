export declare const MAX_PROMPT_CHARS = 32768;
export declare const DEFAULT_TIMEOUT_MS = 120000;
export declare const MIN_TIMEOUT_MS = 10000;
export declare const MAX_TIMEOUT_MS = 600000;
export interface RunRequest {
    prompt: string;
    timeoutMs: number;
}
export type RunRequestValidation = {
    ok: true;
    request: RunRequest;
} | {
    ok: false;
    message: string;
};
export declare function validateRunRequest(rawBody: Buffer): RunRequestValidation;
