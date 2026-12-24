import * as assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, test } from "bun:test";
import { parse } from "./parse.js";

const ROOT = await mkdtemp(join(tmpdir(), "uvu-parse-"));
const FILES = [
  "test.js",
  "tests.ts",
  "index.test.cjs",
  "index.spec.mts",
  "index.tests.js",
  "tests/foo.js",
  "tests/odd-name.mjs",
  "tests/nested/a.d.js",
  "tests/deep/a.jsx",
  "tests/a.cts",
  "tests/b.tsx",
  "tests/c.ts",
  "tests/d.mts",
  "__tests__/more.js",
  "src/__test__/file.ts",
  "src/test/other.js",
];

beforeAll(async () => {
  for (let file of [
    ...FILES,
    "other.ts",
    "test.txt",
    "tests/readme.md",
    "tests/t.d.ts",
    "tests/t.d.mts",
    "tests/t.d.cts",
    "tests/node_modules/fail.js",
    "tests/.git/fail.js",
    "node_modules/a/tests/skip.js",
    ".git/tests/skip.js",
  ]) {
    await Bun.write(join(ROOT, file), "");
  }
});

afterAll(() => rm(ROOT, { recursive: true, force: true }));

test("root discovery finds only tests in stable order", async () => {
  let { suites, requires, dir } = await parse(undefined, undefined, {
    cwd: ROOT,
  });
  assert.equal(dir, ROOT);
  assert.equal(requires, false);
  assert.deepEqual(
    suites.map((x) => x.name),
    [...FILES].sort((a, b) => a.localeCompare(b)),
  );
  for (let suite of suites) {
    assert.equal(isAbsolute(suite.name), false);
    assert.equal(suite.file, join(ROOT, suite.name));
  }
});

test("directory discovery uses extensions, not test names", async () => {
  let expected = FILES.filter((name) => name.startsWith("tests/"))
    .map((name) => name.slice(6))
    .sort();
  for (let result of [
    await parse("tests", "", { cwd: ROOT }),
    await parse(join(ROOT, "tests")),
    await parse(relative(process.cwd(), join(ROOT, "tests"))),
  ]) {
    assert.equal(result.dir, join(ROOT, "tests"));
    assert.deepEqual(result.suites.map((x) => x.name).sort(), expected);
  }
  let all = await parse(".", "", { cwd: ROOT });
  assert.ok(all.suites.some((x) => x.name === "other.ts"));
});

test("custom patterns override the extensions and declaration exclusions", async () => {
  let { suites } = await parse("tests", "^t\\.d\\.[mc]?ts$", { cwd: ROOT });
  assert.deepEqual(
    suites.map((x) => x.name),
    ["t.d.cts", "t.d.mts", "t.d.ts"],
  );
  let markdown = await parse("tests", /^readme\.md$/, { cwd: ROOT });
  assert.equal(markdown.suites[0]?.name, "readme.md");
});

test("matches paths relative to the requested directory", async () => {
  for (let pattern of [/^nested\/a/, "^NESTED/a"]) {
    let { suites } = await parse("tests", pattern, { cwd: ROOT });
    assert.deepEqual(
      suites.map((x) => x.name),
      ["nested/a.d.js"],
    );
  }
});

test("combines repeatable ignore expressions and skips ignored directories", async () => {
  for (let ignore of [/nested/, "nested", ["nested", /^deep$/]]) {
    let { suites } = await parse("tests", /js$/, { cwd: ROOT, ignore });
    assert.deepEqual(
      suites.map((x) => x.name),
      ["foo.js", "odd-name.mjs"],
    );
  }
  let result = await parse("tests", /./, {
    cwd: ROOT,
    ignore: [/deep/, "^nested$"],
  });
  assert.ok(result.suites.every((x) => !x.name.includes("/")));
});

test("preloads files and installed modules from the given cwd, in order", async () => {
  let cwd = join(ROOT, "preload");
  let output = join(cwd, "loaded");
  let write = (text: string) =>
    `import {appendFileSync} from 'node:fs'; appendFileSync(${JSON.stringify(output)}, '${text}');`;
  await Bun.write(
    join(cwd, "setup.mjs"),
    "await Promise.resolve();" + write("a"),
  );
  await Bun.write(join(cwd, "more#1.mjs"), write("b"));
  await Bun.write(join(cwd, "last.mjs"), write("d"));
  let pkg = join(cwd, "node_modules/fixture");
  await Bun.write(
    join(pkg, "package.json"),
    JSON.stringify({
      name: "fixture",
      type: "module",
      exports: { import: "./preload.js" },
    }),
  );
  await Bun.write(join(pkg, "preload.js"), write("c"));
  let result = await parse(".", undefined, {
    cwd,
    require: [
      "node:path",
      "./setup.mjs",
      join(cwd, "more#1.mjs"),
      "fixture",
      pathToFileURL(join(cwd, "last.mjs")).href,
    ],
  });
  assert.equal(result.requires, true);
  assert.equal(await Bun.file(output).text(), "abcd");
});

test("resolves an import-only scoped subpath without exposing other files", async () => {
  let cwd = join(ROOT, "scoped");
  let pkg = join(cwd, "node_modules/@demo/init");
  await Bun.write(
    join(pkg, "package.json"),
    JSON.stringify({
      name: "@demo/init",
      exports: { "./run": { import: { default: "./setup.mjs" } } },
    }),
  );
  await Bun.write(join(pkg, "setup.mjs"), 'throw Error("in scoped setup")');
  await assert.rejects(
    parse(".", "", { cwd, require: "@demo/init/run" }),
    /in scoped setup/,
  );
  await assert.rejects(
    parse(".", "", { cwd, require: "@demo/init/setup.mjs" }),
    /Cannot find module/,
  );
});

test("distinguishes missing preloads from evaluation errors", async () => {
  await assert.rejects(
    parse(".", "", { cwd: ROOT, require: "missing-uvu-example" }),
    /Cannot find module "missing-uvu-example"/,
  );
  await Bun.write(join(ROOT, "bad.mjs"), 'throw Error("from setup");');
  await assert.rejects(
    parse(".", "", { cwd: ROOT, require: "./bad.mjs" }),
    /from setup/,
  );
});
