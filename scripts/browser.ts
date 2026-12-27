import * as assert from "node:assert/strict";
import { join } from "node:path";
import { beforeAll, test } from "bun:test";
import { chromium, firefox, webkit } from "playwright";
import * as pack from "./pack.js";

type Bundle = typeof import("../src/index.js") & {
  assert: typeof import("../src/assert.js");
};

const ROOT = await pack.setup();
let source: string;

beforeAll(async () => {
  let entry = join(ROOT, "browser.mjs");
  await Bun.write(
    entry,
    `export * from "uvu"; export * as assert from "uvu/assert";`,
  );
  let { outputs } = await Bun.build({
    entrypoints: [entry],
    target: "browser",
  });
  let [bundle] = outputs;
  assert.ok(bundle);
  source = await bundle.text();
});

async function runInBrowser(source: string) {
  let blob = new Blob([source], { type: "text/javascript" });
  let uvu: Bundle = await import(URL.createObjectURL(blob));
  let events: string[] = [];
  async function record(event: string) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    events.push(event);
  }

  let group = uvu.suite("browser", { count: 0 });
  group.before(() => record("before"));
  group.before.each(async (ctx) => {
    await Promise.resolve();
    events.push("start " + ctx.__test__);
  });
  group.after.each(async (ctx) => {
    await record("cleanup " + ctx.__test__);
    ctx.count = 0;
  });
  group.after(() => record("after"));
  group("fails", async (ctx) => {
    events.push("fails");
    ctx.count = await Promise.resolve(1);
    uvu.assert.is(ctx.count, 2, "expected two");
  });
  group("continues", (ctx) => {
    events.push("continues");
    uvu.assert.is(ctx.count, 0);
  });
  let failure = group.run();

  uvu.test("no Node globals", () => {
    events.push("last");
    let names = [
      "process",
      "Buffer",
      "require",
      "module",
      "exports",
      "global",
      "__filename",
      "__dirname",
    ];
    uvu.assert.equal(
      names.filter((name) => name in globalThis),
      [],
    );
  });
  let success = uvu.test.run();
  let { total, passed, skipped, failures } = await uvu.exec();
  return {
    events,
    total,
    passed,
    skipped,
    failures,
    failure: await failure,
    success: await success,
  };
}

for (let engine of [chromium, firefox, webkit]) {
  test(
    engine.name(),
    async () => {
      let browser = await engine.launch();
      try {
        let page = await browser.newPage();
        let run = await page.evaluate(runInBrowser, source);
        let output = (await page.consoleMessages())
          .map((msg) => msg.text())
          .join("\n");
        assert.deepEqual(await page.pageErrors(), []);
        assert.equal(run.failures.length, 1, output);
        let [failure] = run.failures;
        assert.equal(failure?.suite, "browser");
        assert.equal(failure?.name, "fails");
        assert.equal(failure?.message, "expected two");
        assert.equal(run.total, 3);
        assert.equal(run.passed, 2);
        assert.equal(run.skipped, 0);
        assert.deepEqual(run.failure, {
          ok: false,
          total: 2,
          passed: 1,
          skipped: 0,
        });
        assert.deepEqual(run.success, {
          ok: true,
          total: 1,
          passed: 1,
          skipped: 0,
        });
        assert.deepEqual(run.events, [
          "before",
          "start fails",
          "fails",
          "cleanup fails",
          "start continues",
          "continues",
          "cleanup continues",
          "after",
          "last",
        ]);
        assert.match(output, /FAIL\s+browser\s+"fails"/);
        assert.match(output, /expected two\s+\(is\)/);
        assert.match(output, /\+\+2\s+\(Expected\)/);
        assert.match(output, /--1\s+\(Actual\)/);
        assert.match(output, /Passed:\s+2\b/);
        assert.match(output, /Failures:\s+1\b/);
      } finally {
        await browser.close();
      }
    },
    30000,
  );
}
