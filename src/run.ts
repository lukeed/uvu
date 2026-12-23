import { pathToFileURL } from "node:url";
import * as runner from "./runner.js";

import type { Suite } from "./parse.js";

export type { Options } from "./runner.js";

/** Run selected files in order, e.g. `await run((await parse("tests")).suites)`. */
export function run(
  suites: readonly Suite[],
  options: runner.Options = {},
): Promise<runner.Result> {
  return runner.load(
    suites.map(({ name, file }) => ({
      name,
      load: () => import(pathToFileURL(file).href),
    })),
    options,
  );
}
