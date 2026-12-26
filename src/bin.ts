#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { isAbsolute, relative, sep } from "node:path";
import { inspect, parseArgs, stripVTControlCharacters } from "node:util";
import * as color from "./color.js";
import { parse } from "./parse.js";
import { run } from "./run.js";

const HELP = `
  Usage
    $ uvu [dir] [pattern] [options]

  Options
    -b, --bail               Stop on the first failure
    -t, --test-name-pattern  Run tests matching a name pattern
    -i, --ignore             Skip matching paths (repeatable)
    -r, --require            Preload a module (repeatable)
    -C, --cwd                Resolve paths from this directory (default .)
    -c, --color              Enable colors
        --no-color           Disable colors
        --no-only            Run tests even when .only is present
        --no-skip            Run skipped tests with a callback
    -q, --quiet              Print only failures and totals
    -v, --version            Print the current version
    -h, --help               Show this message
`;

async function main() {
  let { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      bail: { type: "boolean", short: "b" },
      "test-name-pattern": { type: "string", short: "t" },
      ignore: { type: "string", short: "i", multiple: true },
      require: { type: "string", short: "r", multiple: true },
      cwd: { type: "string", short: "C" },
      color: { type: "boolean", short: "c" },
      "no-color": { type: "boolean" },
      "no-only": { type: "boolean" },
      "no-skip": { type: "boolean" },
      quiet: { type: "boolean", short: "q" },
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) return console.log(HELP);
  if (values.version) {
    let pkg: { version: string } = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    );
    return console.log(`uvu, ${pkg.version}`);
  }
  if (positionals.length > 2)
    throw new Error("Usage: uvu [dir] [pattern] [options]");
  if (!process.versions.deno && !process.versions.bun)
    process.setSourceMapsEnabled?.(true);
  if (values["no-color"] || values.color) color.configure(!values["no-color"]);
  let [dir, pattern] = positionals;
  let filter = values["test-name-pattern"];
  try {
    var testNamePattern =
      filter === undefined ? undefined : new RegExp(filter, "i");
  } catch (cause) {
    throw new Error(`Invalid --test-name-pattern: ${filter}`, { cause });
  }
  let { suites } = await parse(dir, pattern, values);
  let cwd = process.cwd();
  for (let suite of suites) {
    let name = relative(cwd, suite.file).split(sep).join("/");
    suite.name =
      isAbsolute(name) || name.startsWith("../") ? name : `./${name}`;
  }
  await run(suites, {
    testNamePattern,
    bail: values.bail,
    quiet: values.quiet,
    only: !values["no-only"],
    skip: !values["no-skip"],
  });
}

main().catch((error: unknown) => {
  if (process.argv.includes("--no-color"))
    process.stderr.write(
      stripVTControlCharacters(inspect(error, { colors: false })) + "\n",
    );
  else console.error(error);
  process.exitCode = 1;
});
