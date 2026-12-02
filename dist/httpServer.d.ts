import { type IncomingMessage, type Server, type ServerResponse } from 'node:http';
export interface HttpServerHandle {
    server: Server;
    listen(host: string, port: number): Promise<{
        host: string;
        port: number;
    }>;
    close(): Promise<void>;
    closeIdleConnections(): void;
    closeAllConnections(): void;
    unref(): void;
}
export declare function createHttpServer(handler: (req: IncomingMessage, res: ServerResponse) => void): HttpServerHandle;
