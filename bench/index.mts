import { join } from "node:path";
import { $ } from "bun";

const runners = {
  ava: ["suites/ava/index.spec.mjs"],
  jest: ["suites/jest", "--env=node", "--runInBand"],
  mocha: ["suites/mocha"],
  tape: ["suites/tape"],
  uvu: ["suites/uvu"],
};

for (let [name, args] of Object.entries(runners)) {
  let dir = join(import.meta.dir, "node_modules", name);
  let { bin }: { bin: string | Record<string, string> } = await Bun.file(
    join(dir, "package.json"),
  ).json();
  let file = typeof bin === "string" ? bin : bin[name];
  if (!file) throw new Error(`No executable for ${name}`);
  let start = performance.now();
  await $`node ${join(dir, file)} ${args}`.cwd(import.meta.dir);
  console.log(`~> "${name}" took ${Math.round(performance.now() - start)}ms\n`);
}
