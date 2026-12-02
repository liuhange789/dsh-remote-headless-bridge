import type { IncomingMessage } from 'node:http';
export declare const MAX_BODY_BYTES: number;
export type BodyReadResult = {
    ok: true;
    body: Buffer;
} | {
    ok: false;
    code: 'request_too_large';
    message: string;
} | {
    ok: false;
    code: 'invalid_request';
    message: string;
};
export declare function readBody(req: IncomingMessage): Promise<BodyReadResult>;
