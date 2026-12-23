import { readdir } from "node:fs/promises";
import { createRequire, isBuiltin } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** A discovered file, e.g. `{name: "math.js", file: "/project/test/math.js"}`. */
export type Suite = {
  /** The relative file path */
  name: string;
  /** The absolute file path */
  file: string;
};

type Pattern = string | RegExp;

/** Search and preload options, e.g. `{cwd: "app", ignore: /fixtures/}`. */
export type Options = {
  cwd?: string;
  ignore?: Pattern | readonly Pattern[];
  require?: string | readonly string[];
};

/** The result of discovery, e.g. `let { dir, suites } = await parse()`. */
export type Argv = { dir: string; suites: Suite[]; requires: boolean };

const EXTENSION = /\.(?:[mc]?[jt]s|[jt]sx)$/i;
const DECLARATION = /\.d\.[mc]?ts$/i;
const TEST =
  /(?:^|\/)(?:tests?|__tests?__)\/|(?:^tests?|\.(?:tests?|spec))\.[^./]+$/i;

/** Discover tests relative to a directory, e.g. `await parse("tests", /math/)`. */
export async function parse(
  dir?: string,
  pattern?: Pattern,
  options: Options = {},
): Promise<Argv> {
  let cwd = resolve(options.cwd || ".");
  let root = resolve(cwd, dir || ".");
  let suites: Suite[] = [];
  let include = pattern && new RegExp(pattern, "i");
  let ignores = [options.ignore ?? []]
    .flat()
    .map((value) => new RegExp(value, "i"));
  let preloads = [options.require ?? []].flat().filter(Boolean);

  if (preloads.length) {
    let base = pathToFileURL(join(cwd, "package.json"));
    let local = createRequire(base);
    for (let name of preloads) {
      if (isBuiltin(name) || name.startsWith("file:")) {
        await import(name);
        continue;
      }
      try {
        var href = pathToFileURL(local.resolve(name)).href;
      } catch {
        href = await fallback(name, cwd, base);
      }
      await import(href);
    }
  }

  // @modified lukeed/totalist
  async function collect(directory: string, prefix: string) {
    let entries = await readdir(directory, { withFileTypes: true });
    for (let entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      let name = prefix + entry.name;
      if (ignores.some((re) => re.test(name))) continue;
      let file = join(directory, entry.name);
      if (entry.isDirectory()) {
        await collect(file, name + "/");
        continue;
      }
      if (!entry.isFile()) continue;
      if (include) {
        if (!include.test(name)) continue;
      } else {
        if (!EXTENSION.test(name) || DECLARATION.test(name)) continue;
        if (!dir && !TEST.test(name)) continue;
      }
      suites.push({ name, file });
    }
  }
  await collect(root, "");
  suites.sort((a, b) => a.name.localeCompare(b.name));
  return { dir: root, suites, requires: preloads.length > 0 };
}

/** Support the old `-r tests/setup` shorthand and import-only package exports. */
async function fallback(name: string, cwd: string, base: URL) {
  try {
    return pathToFileURL(createRequire(base).resolve(resolve(cwd, name))).href;
  } catch {
    let esm = await import("import-meta-resolve");
    try {
      return esm.resolve(name, base.href);
    } catch (error) {
      throw new Error(`Cannot find module "${name}"`, { cause: error });
    }
  }
}
