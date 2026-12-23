import { pathToFileURL } from "node:url";
import * as runner from "./runner.js";
import * as registry from "./suite.js";

import type { Suite } from "./parse.js";

export type { Options } from "./runner.js";

/** Run selected files in order, e.g. `await run((await parse("tests")).suites)`. */
export function run(
  suites: readonly Suite[],
  options: runner.Options = {},
): Promise<runner.Result> {
  let original = registry.test;
  let files = suites.map(({ name, file }) => ({
    name,
    load() {
      registry.reset();
      return load(file);
    },
  }));
  return runner.load(files, options).finally(() => registry.reset(original));
}

/** Bun 1.5 treats even a URL-encoded question mark as the start of a query. */
function load(file: string) {
  if (typeof Bun === "undefined" || !file.includes("?")) {
    return import(pathToFileURL(file).href);
  }
  let loader: Bun.Loader = file.endsWith(".tsx")
    ? "tsx"
    : file.endsWith(".jsx")
      ? "jsx"
      : /\.[cm]?ts$/.test(file)
        ? "ts"
        : "js";
  Bun.plugin({
    name: "uvu",
    setup(builder) {
      builder.module(file, async () => ({
        loader,
        contents: await Bun.file(file).text(),
      }));
    },
  });
  return import(file);
}
