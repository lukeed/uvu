import * as assert from "node:assert/strict";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, test } from "bun:test";

import pkg from "../package.json" with { type: "json" };

const ROOT = await mkdtemp(join(tmpdir(), "uvu consumer-"));
const BIN = "node_modules/uvu/dist/bin.js";
const ESM = `
  import { test, suite } from "uvu";
  import * as assert from "uvu/assert";
  import * as diff from "uvu/diff";
  import { parse } from "uvu/parse";
  import { run } from "uvu/run";

  test("exports", () => {
    assert.type(parse, "function");
    assert.type(run, "function");
    assert.match(diff.compare(Symbol("x"), 1), "Symbol(x)");
    assert.equal({x: [1]}, {x: [1]});
    assert.throws(() => { throw Error("expected") }, "pect", "missing");
  });
  test("async", async () => {
    await assert.rejects(Promise.reject("reason"), /reason/);
  });
  test.run();
  let math = suite("math", { count: 0 });
  math.before(ctx => ctx.count++);
  math("add", ctx => assert.is(ctx.count, 1));
  math.run();
`;
const CJS = `
  let { test } = require("uvu");
  let assert = require("uvu/assert");
  test("require(esm)", async () => {
    for (let name of ["uvu", "uvu/assert", "uvu/diff", "uvu/parse", "uvu/run"]) {
      let imported = await import(name);
      let required = require(name);
      for (let key of Object.keys(imported)) assert.is(required[key], imported[key]);
    }
  });
  test.run();
`;
const FAILURES = `
  import { suite, test } from "uvu";
  import * as assert from "uvu/assert";
  let setup = suite("setup");
  setup.before(() => { throw Error("before error") });
  setup("blocked", () => console.log("blocked test ran"));
  setup.after(() => console.log("after setup"));
  setup.run();

  let hooks = suite("hooks");
  hooks.before.each(ctx => { if (ctx.__test__ === "setup") throw "before.each error" });
  hooks.after.each(ctx => { console.log("cleanup: " + ctx.__test__); throw Error("teardown error") });
  hooks.after.each(() => console.log("second cleanup"));
  hooks.after(async () => { throw Error("after error") });
  hooks.after(() => console.log("last cleanup"));
  hooks("setup", () => console.log("blocked test ran"));
  hooks("body", () => { throw Error("body error", { cause: new Error("inner error") }) });
  hooks("pass", () => {});
  hooks.run();

  test("nullish", () => { throw null });
  test("reject", async () => { throw undefined });
  test("reason", () => Promise.reject("string rejected"));
  test("non-Error", () => { throw { message: "plain object" } });
  test("number", () => { throw 42 });
  test("symbol", () => { throw Symbol("reason") });
  test("diff", () => assert.fixture("foo\\n", "foo"));
  test("last", () => console.log("ran last"));
  test.run();
`;

function execute(cmd: string[], status = 0, env?: Record<string, string>) {
  let child = Bun.spawnSync(cmd, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    timeout: 10000,
  });
  let stdout = child.stdout.toString();
  let stderr = child.stderr.toString();
  assert.equal(
    child.exitCode,
    status,
    `${cmd.join(" ")}\n${stdout}\n${stderr}`,
  );
  return { stdout, stderr };
}

const NODE = execute(["node", "-p", "process.versions.node"]).stdout.trim();
const FLAG = Bun.semver.satisfies(NODE, "<20.19 || >=22 <22.12")
  ? ["--experimental-require-module"]
  : [];

beforeAll(async () => {
  let archive = join(ROOT, "uvu.tgz");
  let pack = Bun.spawnSync(["bun", "pm", "pack", "--filename", archive], {
    cwd: join(import.meta.dir, ".."),
  });
  assert.equal(pack.exitCode, 0, pack.stderr.toString());
  await Bun.write(
    join(ROOT, "package.json"),
    JSON.stringify({
      private: true,
      type: "module",
      dependencies: { uvu: "./uvu.tgz" },
    }),
  );
  execute(["bun", "install", "--ignore-scripts"]);
  await cp(
    join(ROOT, "node_modules/uvu"),
    join(ROOT, "independent/node_modules/uvu"),
    { recursive: true },
  );
  let files: Record<string, string> = {
    "test.mjs": ESM,
    "automatic.mjs": `
      import {test, suite} from "uvu";
      test("first", async () => {
        await new Promise(resolve => setTimeout(resolve, 5));
        console.log("automatic default");
      });
      let auth = suite("Auth", { count:0 });
      auth.only("refresh", ctx => console.log("automatic named " + ctx.count));
      auth("ignored", () => { throw Error("not selected") });
      auth.skip("skip", () => { throw Error("skipped test ran") });
      auth.before(ctx => { ctx.count++ });
      auth.after(() => console.log("automatic cleanup"));
      let skipped = suite("skipped");
      skipped.skip();
      skipped.before(() => console.log("skipped suite setup"));
      console.log("registered");`,
    "automatic-fail.mjs": `
      import {test} from "uvu";
      test("bad", () => Promise.reject("implicit failure"));
      test.after.each(() => console.log("cleanup once"));
      test("good", () => console.log("continuing"));`,
    "busy.mjs": `
      import { test } from "uvu";
      let timer = setInterval(() => {}, 1000);
      test("ready", () => console.log("ready"));
      test.after(() => clearInterval(timer));`,
    "automatic.cjs": `
      let {test} = require("uvu");
      test("first", () => console.log("implicit cjs"));`,
    "mixed.mjs": `
      import {suite, test} from "uvu";
      test("one", () => console.log("explicit call"));
      let summary = test.run();
      test("two", () => console.log("implicit call"));
      let other = suite("named");
      other("three", () => console.log("other call"));
      if (!(await summary).ok) throw Error("expected success");`,
    "summaries.mjs": `
      import {suite, test} from "uvu";
      let setup = suite("setup");
      setup.before(() => { throw Error("setup failed") });
      setup("blocked", () => { throw Error("unexpected test") });
      let cleanup = suite("cleanup");
      cleanup("pass", () => {});
      cleanup.after(async () => { throw Error("cleanup failed") });
      let both = suite("both");
      both("fail", () => { throw Error("test failed") });
      both.after.each(() => { throw Error("cleanup failed too") });
      test.skip("later");
      test("next", async () => {});
      let results = await Promise.all([setup.run(), cleanup.run(), both.run(), test.run()]);
      console.log("summaries=" + JSON.stringify(results));`,
    "selected.mjs": `
      import {suite, test} from "uvu";
      let other = suite("other");
      other("elsewhere", () => {});
      test("yes", () => {});
      test("no", () => { throw Error("not selected") });
      test.skip("yes skip");
      test.skip("no skip");
      console.log("selected=" + JSON.stringify(await test.run()));`,
    "late.mjs": `
      import {test} from "uvu";
      test("old", () => { throw Error("too soon") });
      await new Promise(resolve => setTimeout(resolve, 10));
      test.only("new", () => console.log("module loaded"));`,
    "browser.mjs": `
      import {test} from "uvu";
      import * as assert from "uvu/assert";
      test("browser", () => assert.equal({one:1},{one:1}));`,
    "native.mjs": `
      import {test} from "uvu";
      import * as assert from "node:assert/strict";
      test("native", () => assert.deepEqual({one:1}, {one:2}));
      test.run();`,
    "maps/original.ts": `
      import {test} from "uvu";
      let value: number = 1;
      test("maps", () => { if (value) throw Error("mapped") });
      test.run();`,
    "require.cjs": CJS,
    "typed.ts": `import {test} from "uvu"; let value: number = 1; test("typed", () => { if (value !== 1) throw Error() });`,
    "failures.mjs": FAILURES,
    "exit.mjs":
      'import {test} from "uvu"; test("exit", () => process.exit(0)); test.run();',
    "pending.mjs":
      'import {test} from "uvu"; test("pending", () => new Promise(() => {})); test.run();',
    "project/node_modules/only-import/package.json": JSON.stringify({
      name: "only-import",
      type: "module",
      exports: { import: "./setup.js" },
    }),
    "project/node_modules/only-import/setup.js":
      'globalThis.preloads += " third";',
    "project/setup.mjs":
      'await Promise.resolve(); globalThis.preloads = "first";',
    "project/setup.cjs": 'globalThis.preloads += " second";',
    "project/tests/suite.mjs":
      'import {test} from "uvu"; test("decoy", () => console.log("decoy")); test.run();',
    "project/tests/suite.mjs#one.mjs":
      'import {test} from "uvu"; test("hash", () => console.log("selected")); await test.run();',
    "project/tests/nested/100% file.js":
      'import {test} from "uvu"; test("space", () => console.log("percent")); test.run();',
    "project/tests/types.d.ts": 'throw Error("should not load types");',
    "project/tests/types.d.mts": 'throw Error("should not load types");',
    "project/tests/types.d.cts": 'throw Error("should not load types");',
    "project/tests/nested/preload.js":
      'import {test} from "uvu"; test("setup", () => { if (globalThis.preloads !== "first second third") throw Error("missing preload") }); test.run();',
    "independent/a.mjs": `
      import {test} from "uvu";
      test.before(ctx => ctx.value = 1);
      test("implicit", ctx => {
        if (ctx.value !== 1) throw Error("missing hook");
        console.log("ran first file");
      });`,
    "independent/b.mjs": `
      import {test} from "uvu";
      test("second", ctx => {
        if (ctx.value) throw Error("leaked hook");
        ctx.value = 1;
      });
      test.run();`,
    "independent/c.mjs": `
      import {test} from "uvu";
      test("last", ctx => { if(ctx.value) throw Error("leaked context") });
      test.run();`,
    "filter/auth.mjs": `
      import { suite, test } from "uvu";
      let auth = suite("Auth");
      auth.before(() => console.log("open auth"));
      auth.before.each(ctx => console.log("start " + ctx.__test__));
      auth.after.each(ctx => console.log("end " + ctx.__test__));
      auth.after(() => console.log("close auth"));
      auth("refresh token", async () => console.log("refreshed"));
      auth("sign in", () => console.log("signed in"));
      auth.skip("pending");
      auth.run();
      test("reset", () => console.log("default suite"));
      test.run();
      let other = suite("Other");
      other.before(() => console.log("open other"));
      other.after(() => console.log("close other"));
      other("sign out", () => console.log("signed out"));
      other.run();`,
    "filter/ignored.mjs": 'throw Error("loaded an excluded file");',
    "skips/helper.mjs": "export {};",
    "skips/later.mjs": `
      import {test} from "uvu";
      test.skip();
      test.skip("later", () => { throw Error("skipped test ran") });`,
    "hook.mjs": `
      import {test} from "uvu";
      test.before(() => { throw Error("empty suite setup failed") });
      test.run();`,
    "flags/a.js": `
      import {test} from "uvu";
      test("normal", () => console.log("normal"));
      test.skip("skip", () => console.log("was skipped"));
      test.only("only", () => console.log("focused"));
      test.run();`,
    "bail/a.js": `
      import {test} from "uvu";
      test("fail", () => {throw Error("first error")});
      test("next", () => console.log("later test"));
      test.after(() => console.log("always cleanup"));`,
    "bail/b.js": 'console.log("later file");',
    "by-name.mjs": `
      import * as assert from "uvu/assert";
      import { parse } from "uvu/parse";
      import { run } from "uvu/run";
      let { suites } = await parse("filter", /^auth/);
      await assert.rejects(run(suites, { name: "[" }), error => error instanceof SyntaxError);
      let options = Object.freeze({ name: "^REFRESH TOKEN$" });
      let result = await run(suites, options);
      assert.is(result.passed, 1);
      assert.is(result.skipped, 0);`,
    "program.mjs": `
      import {test, exec} from "uvu";
      import * as assert from "uvu/assert";
      import {parse} from "uvu/parse";
      import {run} from "uvu/run";
      let {suites} = await parse("project/tests", /^suite/);
      let empty = await run([]);
      assert.is(empty.total, 0);
      assert.is(empty.failures.length, 0);
      let summary = await run(suites);
      assert.is(summary.passed, 2);
      let names = /^Auth |^RESET$/g;
      Object.freeze(names);
      let files = await parse("filter", /^auth/);
      let matches = await run(files.suites, {name: names});
      assert.is(matches.passed, 2);
      assert.is(matches.skipped, 1);
      assert.is(names.lastIndex, 0);
      for (let i=0; i<2; i++) {
        test("manual", () => {});
        let local = test.run();
        let result = await exec();
        assert.equal(await local, {ok:true, total:1, passed:1, skipped:0});
        assert.is(result.total, 1);
        console.log("manual pass");
      }`,
  };
  if (process.platform !== "win32") {
    files["special/suite.mjs?two.mjs"] = 'import "./relative.mjs";' + ESM;
    files["special/suite.mjs"] = 'throw Error("wrong file");';
    files["special/relative.mjs"] = "export {};";
  }
  for (let [file, source] of Object.entries(files))
    await Bun.write(join(ROOT, file), source);
}, 60000);

afterAll(() => rm(ROOT, { recursive: true, force: true }));

test("the tarball ships a single ESM graph, types and the installed CLI", async () => {
  let base = join(ROOT, "node_modules/uvu");
  let manifest: typeof pkg = await Bun.file(join(base, "package.json")).json();
  assert.equal(manifest.type, "module");
  assert.ok(Bun.semver.satisfies(NODE, manifest.engines.node));
  assert.ok(!("diff" in manifest.dependencies));
  assert.ok("@lukeed/diff" in manifest.dependencies);
  for (let entry of Object.values(manifest.exports)) {
    if (typeof entry === "string") continue;
    assert.deepEqual(Object.keys(entry), ["types", "default"]);
    assert.ok(await Bun.file(join(base, entry.types)).exists());
    assert.ok(await Bun.file(join(base, entry.default)).exists());
  }
  let files = await readdir(join(base, "dist"));
  assert.ok(
    files.every(
      (file) => !file.includes(".test.") && /\.(?:js|d\.ts)$/.test(file),
    ),
  );
  let command =
    process.platform === "win32"
      ? ["bun", "run", "uvu"]
      : [join(ROOT, "node_modules/.bin/uvu")];
  let help = execute([...command, "--help"]).stdout;
  assert.match(help, /uvu \[dir\] \[pattern\]/);
  assert.match(help, /-t, --title\s/);
  assert.match(help, /--allow-empty\s/);
  assert.ok(execute([...command, "--version"]).stdout.includes(pkg.version));
  assert.match(
    execute([...command, "project/tests", "^suite\\.mjs#one"]).stdout,
    /selected/,
  );
});

test("bundles for browsers and runs from stdin", async () => {
  let [bundle] = (
    await Bun.build({
      entrypoints: [join(ROOT, "browser.mjs")],
      target: "browser",
      format: "iife",
    })
  ).outputs;
  assert.ok(bundle);
  let child = Bun.spawnSync(["node"], {
    cwd: ROOT,
    stdin: new Uint8Array(await bundle.arrayBuffer()),
  });
  assert.equal(child.exitCode, 0, child.stderr.toString());
  assert.match(child.stdout.toString(), /Passed:\s+1/);
});

test("uses source maps for Node CLI failures", () => {
  execute([
    "bun",
    "build",
    "maps/original.ts",
    "--target=node",
    "--packages=external",
    "--sourcemap=inline",
    "--outfile=maps/bundle.mjs",
  ]);
  let { stdout } = execute(["node", BIN, "maps", "bundle"], 1);
  assert.match(stdout, /original\.ts:4:/);
});

test(`Node ${NODE} can require all five ESM entries`, () => {
  assert.match(
    execute(["node", ...FLAG, "automatic.cjs"]).stdout,
    /Passed:\s+1/,
  );
  assert.match(execute(["node", ...FLAG, "require.cjs"]).stdout, /Passed:\s+1/);
  assert.match(
    execute(["node", ...FLAG, BIN, ".", "^require\\.cjs$"]).stdout,
    /Passed:\s+1/,
  );
});

for (let runtime of ["node", "bun", "deno"]) {
  let cli =
    runtime === "deno" ? [runtime, "run", "--allow-read", BIN] : [runtime, BIN];
  describe(runtime, () => {
    test("auto-runs default and named suites once", () => {
      for (let command of [
        [runtime, "automatic.mjs"],
        [...cli, ".", "^automatic\\.mjs$"],
      ]) {
        let { stdout } = execute(command);
        assert.match(
          stdout,
          /registered[\s\S]*automatic default[\s\S]*automatic named 1[\s\S]*automatic cleanup/,
        );
        assert.match(stdout, /Passed:\s+2/);
        assert.match(stdout, /Skipped:\s+3/);
        assert.equal(stdout.match(/Total:/g)?.length, 1);
      }
    });
    test("--title filters automatic suites before their hooks run", () => {
      let { stdout } = execute([
        ...cli,
        ".",
        "^automatic\\.mjs$",
        "--title",
        "^Auth refresh$",
      ]);
      assert.match(stdout, /automatic named 1/);
      assert.match(stdout, /automatic cleanup/);
      assert.doesNotMatch(stdout, /automatic default|skipped suite setup/);
      assert.match(stdout, /Passed:\s+1/);
      assert.match(stdout, /Skipped:\s+0/);
    });
    test("does not wait for open handles before starting a direct file", () => {
      assert.match(execute([runtime, "busy.mjs"]).stdout, /Passed:\s+1/);
    });
    test("auto-runs failures with a nonzero exit and cleanup", () => {
      for (let command of [
        [runtime, "automatic-fail.mjs"],
        [...cli, ".", "^automatic-fail\\.mjs$"],
      ]) {
        let { stdout } = execute(command, 1);
        assert.match(stdout, /implicit failure/);
        assert.match(stdout, /continuing/);
        assert.equal(stdout.match(/cleanup once/g)?.length, 2);
        assert.match(stdout, /Failures:\s+1/);
      }
    });
    test("supports explicit and implicit .run() in the same file", () => {
      for (let command of [
        [runtime, "mixed.mjs"],
        [...cli, ".", "^mixed\\.mjs$"],
      ]) {
        let { stdout } = execute(command);
        assert.match(
          stdout,
          /explicit call[\s\S]*implicit call[\s\S]*other call/,
        );
        assert.match(stdout, /Passed:\s+3/);
        assert.equal(stdout.match(/Total:/g)?.length, 1);
      }
    });
    test("returns suite counts and reflects failures in hooks", () => {
      for (let command of [
        [runtime, "summaries.mjs"],
        [...cli, ".", "^summaries\\.mjs$"],
      ]) {
        let { stdout } = execute(command, 1);
        let summaries = stdout.match(/summaries=(.*)/)?.[1];
        assert.ok(summaries, stdout);
        assert.deepEqual(JSON.parse(summaries), [
          { ok: false, total: 0, passed: 0, skipped: 1 },
          { ok: false, total: 1, passed: 1, skipped: 0 },
          { ok: false, total: 1, passed: 0, skipped: 0 },
          { ok: true, total: 1, passed: 1, skipped: 1 },
        ]);
        assert.match(stdout, /Total:\s+3/);
        assert.match(stdout, /Passed:\s+2/);
        assert.match(stdout, /Skipped:\s+2/);
        assert.match(stdout, /Failures:\s+4/);
      }
    });
    test("a queued suite that never starts after bail returns no counts", () => {
      let { stdout } = execute([...cli, ".", "^summaries\\.mjs$", "--bail"], 1);
      let summaries = stdout.match(/summaries=(.*)/)?.[1];
      assert.ok(summaries, stdout);
      let stopped = { ok: false, total: 0, passed: 0, skipped: 0 };
      assert.deepEqual(JSON.parse(summaries), [
        { ...stopped, skipped: 1 },
        stopped,
        stopped,
        stopped,
      ]);
      assert.match(stdout, /Skipped:\s+1/);
      assert.match(stdout, /Failures:\s+1/);
    });
    test("suite counts include only names matching --title", () => {
      for (let { pattern, total, skipped } of [
        { pattern: "^yes", total: 1, skipped: 1 },
        { pattern: "^yes skip$", total: 0, skipped: 1 },
        { pattern: "^elsewhere$", total: 0, skipped: 0 },
      ]) {
        let { stdout } = execute([
          ...cli,
          ".",
          "^selected\\.mjs$",
          "--title",
          pattern,
        ]);
        let data = stdout.match(/selected=(.*)/)?.[1];
        assert.ok(data, stdout);
        assert.deepEqual(JSON.parse(data), {
          ok: true,
          total,
          passed: total,
          skipped,
        });
      }
    });
    test("collects the whole module before the CLI auto-runs it", () => {
      let { stdout } = execute([...cli, ".", "^late\\.mjs$"]);
      assert.match(stdout, /module loaded/);
      assert.match(stdout, /Skipped:\s+1/);
    });
    test("runs the file directly without flags", () => {
      let { stdout } = execute([runtime, "test.mjs"]);
      assert.match(stdout, /Passed:\s+3/);
      assert.equal(stdout.match(/Total:/g)?.length, 1);
    });
    test("runs all discovered files from the selected cwd", () => {
      let flags = [
        "-C",
        "project",
        "-r",
        "./setup.mjs",
        "-r",
        "./setup.cjs",
        "-r",
        "only-import",
        "--no-color",
      ];
      for (let args of [[], ["tests"]]) {
        let { stdout } = execute([...cli, ...flags, ...args]);
        assert.match(stdout, /\.\/project\/tests\/nested\/100% file.js/);
        assert.match(stdout, /percent/);
        assert.match(stdout, /selected/);
        assert.match(stdout, /decoy/);
        assert.doesNotMatch(stdout, /types\.d\./);
        assert.match(stdout, /Passed:\s+4/);
        assert.equal(stdout.match(/Total:/g)?.length, 1);
      }
    });
    test("matches names before formatting them, without treating # as a fragment", () => {
      let { stdout } = execute([
        ...cli,
        "tests",
        "^suite\\.mjs#one\\.mjs$",
        "--cwd",
        "project",
        "--no-color",
      ]);
      assert.match(stdout, /\.\/project\/tests\/suite\.mjs#one\.mjs/);
      assert.match(stdout, /selected/);
      assert.doesNotMatch(stdout, /decoy/);
      assert.match(stdout, /Passed:\s+1/);
      if (process.platform !== "win32")
        assert.match(execute([...cli, "special", "two"]).stdout, /Passed:\s+3/);
    });
    test("isolates registrations with a second install but prints one report", () => {
      let { stdout } = execute([...cli, "independent", "--no-color"], 0, {
        FORCE_COLOR: "1",
      });
      assert.equal(stdout.match(/Total:/g)?.length, 1);
      assert.doesNotMatch(stdout, /\x1b/);
      assert.match(stdout, /Passed:\s+3/);
      assert.equal(stdout.match(/ran first file/g)?.length, 1);
      assert.doesNotMatch(stdout, /leaked/);
    });
    test("reports where it looked when no files match", () => {
      let pattern = "^missing\\.mjs$";
      let args = [...cli, "-C", "project", "tests", pattern];
      let { stderr } = execute(args, 1);
      assert.match(stderr, /No files matched/);
      assert.ok(stderr.includes(join(ROOT, "project", "tests")), stderr);
      assert.ok(stderr.includes(pattern), stderr);
      assert.doesNotMatch(stderr, /Title:/);
      assert.equal(execute([...args, "--allow-empty"]).stderr, "");

      let implicit = execute([...cli, "--cwd", "skips"], 1);
      assert.match(implicit.stderr, /No files matched/);
      assert.match(implicit.stderr, /Pattern:\s+.*default/);
    });
    test("distinguishes a file with no tests from a missing file", () => {
      let args = [...cli, "skips", "-i", "later"];
      let { stdout, stderr } = execute(args, 1);
      assert.match(stdout, /helper\.mjs/);
      assert.match(stderr, /No tests matched/);
      assert.ok(stderr.includes(join(ROOT, "skips")), stderr);
      assert.match(stderr, /Pattern:\s+.*default/);
      assert.match(stderr, /Ignore:\s+later/);
      assert.equal(execute([...args, "--allow-empty"]).stderr, "");
    });
    test("reports the title when it filters out tests and skips", () => {
      let pattern = "^auth\\.mjs$";
      let title = "^Auth revoke$";
      for (let flag of ["-t", "--title"]) {
        let args = [...cli, "filter", pattern, flag, title, "-q", "--no-color"];
        let { stdout, stderr } = execute(args, 1, { FORCE_COLOR: "1" });
        assert.match(stdout, /Skipped:\s+0/);
        assert.doesNotMatch(stdout, /open auth|open other/);
        assert.match(stderr, /No tests matched/);
        assert.ok(stderr.includes(join(ROOT, "filter")), stderr);
        assert.ok(stderr.includes(pattern), stderr);
        assert.ok(stderr.includes(title), stderr);
        assert.doesNotMatch(stderr, /\x1b/);
        assert.equal(execute([...args, "--allow-empty"]).stderr, "");
      }
    });
    test("counts matches across files, including intentional skips", () => {
      let skipped = execute([...cli, "skips"]);
      assert.match(skipped.stdout, /Total:\s+0/);
      assert.match(skipped.stdout, /Skipped:\s+2/);
      assert.equal(skipped.stderr, "");
      let later = execute([...cli, "skips", "-t", "^later$"]);
      assert.match(later.stdout, /Skipped:\s+1/);
      let selected = execute([...cli, "independent", "-t", "^second$"]);
      assert.match(selected.stdout, /Passed:\s+1/);
    });
    test("does not mistake a hook failure for an empty run", () => {
      let { stdout, stderr } = execute([...cli, ".", "^hook\\.mjs$"], 1);
      assert.match(stdout, /empty suite setup failed/);
      assert.doesNotMatch(stderr, /No tests matched/);
    });
    test("--allow-empty leaves other failures alone", () => {
      for (let { args, error } of [
        { args: ["missing-directory"], error: /missing-directory/ },
        { args: ["filter", "["], error: /regular expression/i },
        { args: ["filter", "-t", "["], error: /Invalid --title/ },
        {
          args: ["skips", "none", "-r", "./missing.mjs"],
          error: /missing\.mjs/,
        },
        { args: ["filter", "ignored"], error: /loaded an excluded file/ },
        { args: [".", "^hook\\.mjs$"], error: /empty suite setup failed/ },
        { args: ["bail", "-b"], error: /first error/ },
      ]) {
        let { stdout, stderr } = execute([...cli, "--allow-empty", ...args], 1);
        assert.match(stdout + stderr, error);
        assert.doesNotMatch(stderr, /No (files|tests) matched/);
      }
    });
    test("combines ignores", () => {
      let { stdout } = execute([
        ...cli,
        "project/tests",
        "-i",
        "nested",
        "-i",
        "#one",
      ]);
      assert.match(stdout, /decoy/);
      assert.match(stdout, /Passed:\s+1/);
    });
    test("reports every failure and runs cleanup once per test", () => {
      for (let cmd of [
        [runtime, "failures.mjs"],
        [...cli, ".", "^failures\\.mjs$", "--no-color"],
      ]) {
        let { stdout } = execute(cmd, 1);
        for (let text of [
          "before error",
          "after setup",
          "body error",
          "Caused by: inner error",
          "before.each error",
          "teardown error",
          "after error",
          "last cleanup",
          "null",
          "undefined",
          "string rejected",
          "plain object",
          "42",
          "Symbol(reason)",
          "foo↵",
          "ran last",
        ])
          assert.ok(stdout.includes(text), stdout);
        assert.equal(stdout.match(/cleanup: /g)?.length, 3);
        assert.equal(stdout.match(/second cleanup/g)?.length, 3);
        assert.doesNotMatch(stdout, /blocked test ran/);
        assert.match(stdout, /Passed:\s+1/);
        assert.match(stdout, /Failures:\s+14/);
      }
    });
    test("honors --no-color in the report and diff", () => {
      let args = [...cli, ".", "^failures\\.mjs$"];
      assert.doesNotMatch(
        execute([...args, "--no-color"], 1, { FORCE_COLOR: "1" }).stdout,
        /\x1b/,
      );
      assert.match(execute([...args, "--color"], 1).stdout, /\x1b/);
    });
    test("strips colors in native assertions and CLI errors too", () => {
      let env = { FORCE_COLOR: "1" };
      let native = execute(
        [...cli, ".", "^native\\.mjs$", "--no-color"],
        1,
        env,
      );
      assert.match(native.stdout, /FAIL/);
      assert.doesNotMatch(native.stdout, /\x1b/);
      let missing = execute(
        [...cli, "missing-directory", "--no-color"],
        1,
        env,
      );
      assert.match(missing.stderr, /missing-directory/);
      assert.doesNotMatch(missing.stderr, /\x1b/);
    });
    test("stops on the first failure, after cleanup", () => {
      let { stdout } = execute([...cli, "bail", "-b"], 1);
      assert.match(stdout, /first error/);
      assert.match(stdout, /always cleanup/);
      assert.doesNotMatch(stdout, /later test|later file/);
    });
    test("filters names separately from files without running unrelated hooks", () => {
      let files = ["filter", "^auth\\.mjs$", "--no-color"];
      let { stdout } = execute([...cli, ...files, "-t", "^refresh token$"]);
      assert.match(
        stdout,
        /open auth[\s\S]*start refresh token[\s\S]*refreshed[\s\S]*end refresh token[\s\S]*close auth/,
      );
      assert.doesNotMatch(
        stdout,
        /sign in|signed in|other|signed out|default suite/i,
      );
      assert.match(stdout, /Total:\s+1/);
      assert.match(stdout, /Skipped:\s+0/);
      let named = execute([...cli, "--title=^auth (refresh|sign)", ...files]);
      assert.match(named.stdout, /Passed:\s+2/);
      assert.doesNotMatch(named.stdout, /other|default suite/i);
      let plain = execute([...cli, ...files, "-t", "^reset$"]);
      assert.match(plain.stdout, /default suite/);
      assert.doesNotMatch(
        plain.stdout,
        /open auth|close auth|open other|close other/,
      );
    });
    test("matches named skips without a callback, but never runs them", () => {
      let { stdout } = execute([
        ...cli,
        "filter",
        "auth",
        "-t",
        "^pending$",
        "--no-skip",
      ]);
      assert.match(stdout, /Total:\s+0/);
      assert.match(stdout, /Skipped:\s+1/);
      assert.doesNotMatch(stdout, /open auth|close auth/);
    });
    test("name filtering respects only, skip and their overrides", () => {
      let args = [...cli, "flags", "-t", "normal|skip|only"];
      let { stdout } = execute(args);
      assert.match(stdout, /focused/);
      assert.doesNotMatch(stdout, /normal|was skipped/);
      let selected = execute([
        ...cli,
        "flags",
        "--no-only",
        "--no-skip",
        "-t",
        "^skip$",
      ]);
      assert.match(selected.stdout, /was skipped/);
      assert.doesNotMatch(selected.stdout, /normal|focused/);
    });
    test("rejects an invalid test pattern before loading modules", () => {
      let { stdout, stderr } = execute(
        [...cli, "filter", "-t", "[", "--no-color"],
        1,
      );
      assert.match(stderr, /Invalid --title/);
      assert.doesNotMatch(stdout + stderr, /open auth|loaded an excluded file/);
    });
    test("applies focus, skip and quiet flags", () => {
      let focused = execute([...cli, "flags"]).stdout;
      assert.match(focused, /focused/);
      assert.doesNotMatch(focused, /normal|was skipped/);
      let all = execute([
        ...cli,
        "flags",
        "--no-only",
        "--no-skip",
        "--quiet",
      ]).stdout;
      assert.match(all, /Passed:\s+3/);
      assert.doesNotMatch(all, /•|flags\/a/);
    });
    test("doesn't succeed on an early exit or unresolved promise", () => {
      for (let file of ["exit", "pending"]) {
        for (let cmd of [
          [runtime, file + ".mjs"],
          [...cli, ".", `^${file}\\.mjs$`],
        ]) {
          assert.match(execute(cmd, 1).stderr, /Exiting early/);
        }
      }
    });
    test("run matches strings like --title", () => {
      let args =
        runtime === "deno" ? [runtime, "run", "--allow-read"] : [runtime];
      let api = execute([...args, "by-name.mjs"]);
      let selected = execute([
        ...cli,
        "filter",
        "auth",
        "--title",
        "^REFRESH TOKEN$",
      ]);
      for (let output of [api.stdout, selected.stdout]) {
        assert.match(output, /refreshed/);
        assert.doesNotMatch(output, /signed in|default suite|open other/);
        assert.match(output, /Passed:\s+1/);
      }
    });
    test("runs several programmatic batches without replaying them", () => {
      let args =
        runtime === "deno" ? [runtime, "run", "--allow-read"] : [runtime];
      let { stdout } = execute([...args, "program.mjs"]);
      assert.equal(stdout.match(/manual pass/g)?.length, 2);
      assert.equal(stdout.match(/Total:/g)?.length, 5);
      assert.doesNotMatch(stdout, /native code/);
    });
    if (runtime !== "node" || Bun.semver.satisfies(NODE, "^22.18 || >=23.6")) {
      test("executes native TypeScript files directly and via discovery", () => {
        assert.match(execute([runtime, "typed.ts"]).stdout, /Passed:\s+1/);
        assert.match(
          execute([...cli, ".", "^typed\\.ts$"]).stdout,
          /Passed:\s+1/,
        );
      });
    }
  });
}

test("checks a strict NodeNext consumer against the packed declarations", async () => {
  await Bun.write(
    join(ROOT, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        module: "NodeNext",
        target: "ES2022",
        lib: ["ES2022"],
        types: [],
        noEmit: true,
      },
      files: ["api.mts"],
    }),
  );
  await Bun.write(
    join(ROOT, "api.mts"),
    `
    import { suite, exec } from "uvu";
    import * as assert from "uvu/assert";
    import * as diff from "uvu/diff";
    import { parse } from "uvu/parse";
    import { run } from "uvu/run";
    import type { Test, Callback, Result } from "uvu";
    import type { Options, Suite } from "uvu/parse";

    let ctx = {count: 1};
    let t: Test<typeof ctx> = suite("math", ctx);
    let callback: Callback<typeof ctx> = state => state.count++;
    t.before.each(callback);
    t("typed", async ({count, __test__, __suite__}) => {
      assert.is(count, 2);
      assert.equal({count}, {count: 2});
      assert.type(__test__, "string");
      assert.match(__suite__, /math/);
      assert.type(1n, "bigint");
      assert.not.type(1n, "symbol");
      assert.throws(() => assert.unreachable(), error => error instanceof assert.Assertion);
      await assert.rejects(Promise.reject(null), value => value === null);
      await assert.not.rejects(Promise.resolve());
    });
    let local: Result.Suite = await t.run();
    let ok: boolean = local.ok;
    let counts: number[] = [local.total, local.passed, local.skipped];
    let result: Result = await exec();
    let options: Options = {cwd:"project", ignore:/setup/};
    let files: Suite[] = (await parse("tests", undefined, options)).suites;
    result = await run(files, {bail:true, name:/example/});
    result = await run(files, {name:"refresh token"});
    let report: string = diff.compare(result.passed, 2);
    new assert.Assertion({details:true});
    new assert.Assertion({message:report});
    function narrow(value: unknown) {
      assert.ok(value);
      assert.instance(value, Error);
      value.message.toLowerCase();
    }
  `,
  );
  execute(["bun", "check"]);
  execute(["deno", "check", "--no-lock", "api.mts"]);
  await Bun.write(
    join(ROOT, "api.mts"),
    `
    import * as assert from "uvu/assert";
    assert.is(1, "1");
    assert.equal({id: 1}, {id: "1"});
    assert.type(42, "array");
  `,
  );
  let { stdout, stderr } = execute(["bun", "check"], 1);
  assert.match(stdout + stderr, /3 errors/);
});
