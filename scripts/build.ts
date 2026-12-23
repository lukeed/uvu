import { chmod, rm } from "node:fs/promises";
import { $ } from "bun";

await rm("dist", { recursive: true, force: true });
await $`bunx tsc -p scripts/tsconfig.build.json`;
await chmod("dist/bin.js", 0o755);
