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
export type BridgeConfigResult = {
    ok: true;
    config: BridgeConfig;
} | {
    ok: false;
    reason: string;
    guidance: string;
};
export declare function isLoopback(host: string): boolean;
export declare function resolveBridgeConfig(env?: NodeJS.ProcessEnv): BridgeConfigResult;
