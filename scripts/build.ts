import { chmod, rm } from "node:fs/promises";
import { Glob } from "bun";

let files = new Glob("src/*.ts").scanSync();
let entrypoints = Array.from(files).filter(
  (file) => !file.endsWith(".test.ts"),
);

await rm("dist", { recursive: true, force: true });
await Bun.build({
  entrypoints,
  root: "src",
  outdir: "dist",
  target: "node",
  external: ["*"],
  dts: true,
});
await chmod("dist/bin.js", 0o755);
