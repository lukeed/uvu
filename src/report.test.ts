import * as assert from "node:assert/strict";
import { stripVTControlCharacters as strip } from "node:util";
import { test } from "bun:test";
import { Assertion } from "./assert.js";
import * as report from "./report.js";

test("includes causes and handles cyclic causes", () => {
  let cause = new Error("inner");
  let error = new Error("outer", { cause });
  cause.cause = error;
  let log = strip(report.format("fails", "suite", error));
  assert.match(log, /outer/);
  assert.match(log, /Caused by: inner/);
  assert.match(log, /Caused by: \[Circular\]/);
  assert.match(
    report.format("fails", "", new Error("oops", { cause: 0 })),
    /Caused by: 0/,
  );
});

test("prints details for node and uvu assertions", () => {
  let error = new Assertion({ actual: "foo", expects: "bar", details: true });
  assert.match(strip(report.format("a", "", error)), /\+\+bar/);
  let native = new assert.AssertionError({
    message: "oops",
    actual: 3,
    expected: 4,
    operator: "strictEqual",
  });
  assert.match(strip(report.format("b", "", native)), /--3/);
});

test("reports throws without Error properties", () => {
  for (let value of [null, undefined, "text", 42, false, 1n, Symbol("x")]) {
    assert.ok(
      strip(report.format("name", "suite", value)).includes(String(value)),
    );
  }
  assert.match(
    report.format("a", "", { message: "mine", stack: 42, details: true }),
    /mine/,
  );
  assert.match(report.format("a", "", Object.create(null)), /\{\}/);
  assert.match(
    report.format("a", "", {
      get message() {
        throw Error("oops");
      },
    }),
    /Unprintable/,
  );
});

test("does not repeat a multiline message from the stack", () => {
  let output = report.format("fail", "", new Error("one\nsecond line"));
  assert.equal(output.match(/second line/g)?.length, 1);
});
