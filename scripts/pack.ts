import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { afterAll, beforeAll } from "bun:test";

/** Create a clean install, e.g. `const ROOT = await pack.setup()`. */
export async function setup() {
  let root = await mkdtemp(join(tmpdir(), "uvu consumer-"));
  beforeAll(async () => {
    let archive = join(root, "uvu.tgz");
    await $`bun pm pack --filename ${archive}`
      .cwd(join(import.meta.dir, ".."))
      .quiet();
    await Bun.write(
      join(root, "package.json"),
      JSON.stringify({
        private: true,
        type: "module",
        dependencies: { uvu: "./uvu.tgz" },
      }),
    );
    await $`bun install --ignore-scripts`.cwd(root).quiet();
  }, 60000);
  afterAll(() => rm(root, { recursive: true, force: true }));
  return root;
}
