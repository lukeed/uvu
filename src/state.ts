import type { Batch } from "./runner.js";

/** A workspace and its CLI can have separate installs of uvu. */
export const BATCH = Symbol.for("uvu:1:batch");
export const host: typeof globalThis & { [BATCH]?: Batch } = globalThis;
