import { existsSync, readFileSync } from "node:fs";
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
    let local = createRequire(join(cwd, "package.json"));
    for (let name of preloads) {
      if (isBuiltin(name) || name.startsWith("file:")) {
        await import(name);
        continue;
      }
      let file = lookup(local, name) ?? lookup(local, resolve(cwd, name));
      let href = file ? pathToFileURL(file).href : importOnly(local, name);
      if (!href) throw new Error(`Cannot find module "${name}"`);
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

function lookup(local: NodeJS.Require, name: string) {
  try {
    return local.resolve(name);
  } catch {
    return undefined;
  }
}

/** Require.resolve can't see exports that only have an import condition. */
function importOnly(local: NodeJS.Require, name: string) {
  let id = /^(?:@[^/]+\/)?[^/]+/.exec(name)?.[0];
  if (!id || id.startsWith(".")) return;
  for (let path of local.resolve.paths(id) ?? []) {
    let file = join(path, id, "package.json");
    if (!existsSync(file)) continue;
    let { exports }: { exports?: Record<string, unknown> } = JSON.parse(
      readFileSync(file, "utf8"),
    );
    let key = "." + name.slice(id.length);
    let entry = exports?.[key] ?? (key === "." ? exports : undefined);
    if (!entry || typeof entry !== "object" || !("import" in entry)) return;
    let target = entry.import;
    if (target && typeof target === "object" && "default" in target)
      target = target.default;
    if (typeof target === "string" && target.startsWith("./"))
      return new URL(target, pathToFileURL(file)).href;
    return;
  }
}
