import * as assert from "node:assert/strict";
import { test } from "bun:test";
import * as uvu from "./index.js";

test("suite hooks, context and breadcrumbs run in registration order", async () => {
  let input = {
    count: 0,
    values: [1],
    nested: { a: 1 },
    date: new Date(),
    map: new Map(),
    set: new Set([2]),
  };
  let suite = uvu.suite("math", input);
  let events: string[] = [];
  suite.before(async (ctx) => {
    assert.equal(ctx, input);
    assert.equal(ctx.__suite__, "math");
    assert.equal(ctx.__test__, "");
    await Promise.resolve();
    ctx.values.push(2);
    ctx.nested.a++;
    events.push("before");
  });
  suite.before.each((ctx) => events.push("before " + ctx.__test__));
  suite.after.each((ctx) => events.push("after " + ctx.__test__));
  suite.after((ctx) => {
    events.push("after");
    assert.equal(ctx.__test__, "");
    assert.equal(ctx.count, 2);
  });
  for (let name of ["a", "b"]) {
    suite(name, async (ctx) => {
      assert.equal(ctx.__suite__, "math");
      assert.equal(ctx.__test__, name);
      assert.equal(ctx.date, input.date);
      assert.ok(ctx.set.has(2));
      assert.equal(ctx.map.size, 0);
      ctx.count++;
      events.push(name);
    });
  }
  let first = suite.run();
  suite("c", (ctx) => {
    assert.equal(ctx.count, 2);
    events.push("c");
  });
  let second = suite.run();
  let result = await uvu.exec();
  assert.deepEqual(await first, { ok: true, total: 2, passed: 2, skipped: 0 });
  assert.deepEqual(await second, { ok: true, total: 1, passed: 1, skipped: 0 });
  assert.equal(result.total, 3);
  assert.equal(result.passed, 3);
  assert.equal(result.skipped, 0);
  assert.deepEqual(result.failures, []);
  assert.deepEqual(input.values, [1, 2]);
  assert.equal(input.nested.a, 2);
  assert.deepEqual(events, [
    "before",
    "before a",
    "a",
    "after a",
    "before b",
    "b",
    "after b",
    "after",
    "c",
  ]);
});

test("skip and only select tests within their own suite", async () => {
  let suite = uvu.suite("focus");
  let events: string[] = [];
  suite.before.each((ctx) => events.push(ctx.__test__));
  suite("ordinary", () => assert.fail());
  suite.skip("skipped", () => assert.fail());
  suite.skip();
  suite.only("a", () => {});
  suite.only("b", () => {});
  let focused = suite.run();
  uvu.test.skip("skipped", () => assert.fail());
  uvu.test("default", (ctx) => events.push(ctx.__test__));
  let unnamed = uvu.test.run();
  let { passed, skipped, total } = await uvu.exec();
  assert.deepEqual(await focused, {
    ok: true,
    total: 2,
    passed: 2,
    skipped: 3,
  });
  assert.deepEqual(await unnamed, {
    ok: true,
    total: 1,
    passed: 1,
    skipped: 1,
  });
  assert.deepEqual(events, ["a", "b", "default"]);
  assert.equal(passed, 3);
  assert.equal(total, 3);
  assert.equal(skipped, 4);
});

test("exec consumes the queue only once and removes the exit guard", async () => {
  let exits = process.listenerCount("exit");
  let calls = 0;
  for (let i = 1; i <= 2; i++) {
    uvu.test("run", () => calls++);
    uvu.test.run();
    let result = uvu.exec();
    assert.equal(uvu.exec(), result);
    assert.equal((await result).passed, 1);
    assert.equal(process.listenerCount("exit"), exits);
    assert.equal(calls, i);
  }
});

test("exec waits for suites registered during an async test", async () => {
  let events: string[] = [];
  uvu.test("parent", async () => {
    await Promise.resolve();
    uvu.test("child", () => events.push("child"));
    uvu.test.run();
    events.push("parent");
  });
  uvu.test.run();
  assert.equal((await uvu.exec()).passed, 2);
  assert.deepEqual(events, ["parent", "child"]);
});

test("exec flushes suites in registration order without explicit runs", async () => {
  let events: string[] = [];
  let a = uvu.suite("first"),
    b = uvu.suite("second");
  b("one", () => events.push("b1"));
  a("one", () => events.push("a1"));
  b("two", () => events.push("b2"));
  a.before(() => events.push("setup"));
  b.after(() => events.push("cleanup"));
  assert.deepEqual(events, []);
  let result = await uvu.exec();
  assert.deepEqual(events, ["b1", "b2", "cleanup", "setup", "a1"]);
  assert.equal(result.passed, 3);
});

test("adding a test during cleanup queues it for the same run", async () => {
  let events: string[] = [];
  let group = uvu.suite();
  group("one", () => events.push("one"));
  group.after(async () => {
    await Promise.resolve();
    group("two", () => events.push("two"));
  });
  assert.equal((await uvu.exec()).total, 2);
  assert.deepEqual(events, ["one", "two"]);
});

test("same-named suites have independent queues and hooks", async () => {
  let events: string[] = [];
  let left = uvu.suite("shared name");
  let right = uvu.suite("shared name");
  left.after(() => events.push("left cleanup"));
  right.before(() => events.push("right setup"));
  left("test", () => events.push("left"));
  right("test", () => events.push("right"));
  let result = await uvu.exec();
  assert.equal(result.passed, 2);
  assert.deepEqual(events, ["left", "left cleanup", "right setup", "right"]);
});

test("hook registration alone does not schedule a suite", async () => {
  let calls = 0;
  let helper = uvu.suite("setup");
  helper.before(() => calls++);
  uvu.test("ordinary", () => {});
  assert.equal((await uvu.exec()).passed, 1);
  assert.equal(calls, 0);
  let result = helper.run();
  await uvu.exec();
  assert.deepEqual(await result, { ok: true, total: 0, passed: 0, skipped: 0 });
  assert.equal(calls, 1);
});
