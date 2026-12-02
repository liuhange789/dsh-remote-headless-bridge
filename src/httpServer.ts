import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

export interface HttpServerHandle {
  server: Server;
  listen(host: string, port: number): Promise<{ host: string; port: number }>;
  close(): Promise<void>;
  closeIdleConnections(): void;
  closeAllConnections(): void;
  unref(): void;
}

export function createHttpServer(handler: (req: IncomingMessage, res: ServerResponse) => void): HttpServerHandle {
  const server = createServer(handler);

  const listen = (host: string, port: number): Promise<{ host: string; port: number }> =>
    new Promise((resolve, reject) => {
      const onReady = () => {
        cleanup();
        const address = server.address();
        resolve({
          host: typeof address === 'object' && address !== null ? address.address : host,
          port: typeof address === 'object' && address !== null ? address.port : port,
        });
      };
      const onError = (err: NodeJS.ErrnoException) => {
        cleanup();
        if (err.code === 'EADDRINUSE') {
          reject(
            new Error(
              `Port ${port} is already in use. Another process may be running a headless bridge or service on this port. ` +
                `Choose a different port via DSH_BRIDGE_PORT, or stop the conflicting process.`,
            ),
          );
        } else {
          reject(err);
        }
      };
      const cleanup = () => {
        server.removeListener('listening', onReady);
        server.removeListener('error', onError);
      };
      server.once('listening', onReady);
      server.once('error', onError);
      server.listen(port, host);
    });

  const close = (): Promise<void> =>
    new Promise((resolve) => {
      server.closeIdleConnections();
      server.close(() => resolve());
    });

  return {
    server,
    listen,
    close,
    closeIdleConnections: () => { server.closeIdleConnections(); },
    closeAllConnections: () => { server.closeAllConnections(); },
    unref: () => { server.unref(); },
  };
}