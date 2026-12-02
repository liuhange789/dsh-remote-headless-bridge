export interface BridgeConfig {
  port: number;
  host: string;
  token: string;
  tokenConfigured: boolean;
  maxConcurrent: number;
  loopbackOnly: boolean;
  insecureWarning: string | null;
}

export interface BridgeConfigFailure {
  reason: string;
  guidance: string;
}

export type BridgeConfigResult =
  | { ok: true; config: BridgeConfig }
  | { ok: false; reason: string; guidance: string };

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);

const BUILTIN_DEFAULT_TOKEN = 'dsh-bridge-default';

export function isLoopback(host: string): boolean {
  return LOOPBACK_HOSTS.has(host);
}

function parseIntInRange(value: string | undefined, fallback: number, min: number, max: number): number | null {
  if (value === undefined || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

export function resolveBridgeConfig(env: NodeJS.ProcessEnv = process.env): BridgeConfigResult {
  const port = parseIntInRange(env.DSH_BRIDGE_PORT, 7666, 1, 65535);
  if (port === null) {
    return {
      ok: false,
      reason: 'invalid_port',
      guidance:
        'DSH_BRIDGE_PORT must be an integer between 1 and 65535. Example: DSH_BRIDGE_PORT=7666',
    };
  }

  const maxConcurrent = parseIntInRange(env.DSH_BRIDGE_MAX_CONCURRENT, 3, 1, 32);
  if (maxConcurrent === null) {
    return {
      ok: false,
      reason: 'invalid_max_concurrent',
      guidance:
        'DSH_BRIDGE_MAX_CONCURRENT must be an integer between 1 and 32. Example: DSH_BRIDGE_MAX_CONCURRENT=3',
    };
  }

  const host = env.DSH_BRIDGE_HOST && env.DSH_BRIDGE_HOST !== '' ? env.DSH_BRIDGE_HOST : '127.0.0.1';
  const loopback = isLoopback(host);

  const rawToken = env.DSH_BRIDGE_TOKEN;
  const tokenConfigured = rawToken !== undefined && rawToken !== '';
  const token = tokenConfigured ? (rawToken as string) : '';

  if (!loopback && (!tokenConfigured || token === BUILTIN_DEFAULT_TOKEN)) {
    return {
      ok: false,
      reason: 'insecure_binding',
      guidance:
        'Refusing to start: DSH_BRIDGE_HOST is not loopback but DSH_BRIDGE_TOKEN is missing or set to the built-in default. ' +
        'Set a strong token (>= 16 chars) first: DSH_BRIDGE_TOKEN=<your-strong-token>. ' +
        'Or bind loopback only: DSH_BRIDGE_HOST=127.0.0.1.',
    };
  }

  return {
    ok: true,
    config: {
      port,
      host,
      token,
      tokenConfigured,
      maxConcurrent,
      loopbackOnly: loopback,
      insecureWarning: !loopback ? 'Plain HTTP is bound to a non-loopback address. Keep it behind a private network or a TLS reverse proxy.' : null,
    },
  };
}