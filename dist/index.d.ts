import type { Disposer, DshHostContext } from './types.js';
export declare const name: "dsh-remote-headless-bridge";
export declare const inject: readonly ["logger"];
export declare function apply(ctx: DshHostContext): Disposer;
export default apply;
