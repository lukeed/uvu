import * as check from "node:assert/strict";
import { describe, test } from "bun:test";
import * as assert from "./assert.js";

import type { Message } from "./assert.js";

type Case = [
  operator: string,
  run: (msg?: Message) => void,
  actual: unknown,
  expects: unknown,
  details?: boolean,
];

const INPUT = { x: 1 };
const EXPECT = { x: 2 };
const CASES: Case[] = [
  ["ok", (msg) => assert.ok(0, msg), 0, true],
  ["not", (msg) => assert.not(1, msg), 1, false],
  ["not", (msg) => assert.not.ok("foo", msg), "foo", false],
  ["is", (msg) => assert.is("foo", "bar", msg), "foo", "bar", true],
  ["is.not", (msg) => assert.is.not(INPUT, INPUT, msg), INPUT, INPUT],
  ["equal", (msg) => assert.equal(INPUT, EXPECT, msg), INPUT, EXPECT, true],
  ["not.equal", (msg) => assert.not.equal(INPUT, { x: 1 }, msg), INPUT, INPUT],
  ["type", (msg) => assert.type(true, "object", msg), "boolean", "object"],
  ["not.type", (msg) => assert.not.type(1, "number", msg), "number", "number"],
  ["instance", (msg) => assert.instance("foo", Error, msg), "foo", Error],
  [
    "not.instance",
    (msg) => assert.not.instance(INPUT, Object, msg),
    INPUT,
    Object,
  ],
  ["match", (msg) => assert.match("abc", "xyz", msg), "abc", "xyz"],
  ["match", (msg) => assert.match("abc", /xyz/i, msg), "abc", /xyz/i],
  ["not.match", (msg) => assert.not.match("abc", "bc", msg), "abc", "bc"],
  ["not.match", (msg) => assert.not.match("abc", /a/i, msg), "abc", /a/i],
  ["snapshot", (msg) => assert.snapshot("a", "b", msg), "a", "b", true],
  ["fixture", (msg) => assert.fixture("a", "b", msg), "a", "b", true],
  ["not.snapshot", (msg) => assert.not.snapshot("a", "a", msg), "a", "a"],
  ["not.fixture", (msg) => assert.not.fixture("a", "a", msg), "a", "a"],
  ["unreachable", (msg) => assert.unreachable(msg), true, false],
  ["throws", (msg) => assert.throws(() => 123, undefined, msg), false, true],
  [
    "not.throws",
    (msg) =>
      assert.not.throws(
        () => {
          throw 42;
        },
        undefined,
        msg,
      ),
    42,
    undefined,
    true,
  ],
];

describe("Assertion", () => {
  test("accepts partial options", () => {
    let error = new assert.Assertion();
    check.ok(error instanceof Error);
    check.equal(error.name, "Assertion");
    check.equal(error.code, "ERR_ASSERTION");
    check.equal(error.details, false);
    check.equal(error.operator, undefined);
    check.equal(new assert.Assertion({ message: "oops" }).message, "oops");
    check.equal(new assert.Assertion({ details: true }).details, true);
    check.equal(new assert.Assertion({ details: "more" }).details, "more");
  });

  for (let [operator, run, actual, expects, details] of CASES) {
    test(`${operator} records the failure`, () => {
      check.throws(
        () => run(),
        (err: unknown) => {
          check.ok(err instanceof assert.Assertion);
          check.equal(err.operator, operator);
          check.ok(err.generated);
          check.ok(err.message);
          check.ok(err.stack);
          check.deepEqual(err.actual, actual);
          check.deepEqual(err.expects, expects);
          check.equal(!!err.details, !!details);
          return true;
        },
      );
    });
    test(`${operator} preserves the custom message`, () => {
      check.throws(() => run("mine"), {
        name: "Assertion",
        message: "mine",
        generated: false,
      });
      let error = new Error("original");
      check.throws(
        () => run(error),
        (err: unknown) => err === error,
      );
    });
  }
});

test("ok, not & not.ok", () => {
  assert.ok(1);
  assert.ok([]);
  for (let value of [null, undefined, false, 0, "", NaN]) {
    assert.not(value);
    assert.not.ok(value);
    check.throws(
      () => assert.ok(value),
      (error) =>
        error instanceof assert.Assertion && Object.is(error.actual, value),
    );
  }
  check.equal(assert.not, assert.not.ok);
});

test("is uses strict equality", () => {
  assert.is(0, -0);
  assert.is(INPUT, INPUT);
  assert.is.not(NaN, NaN);
  assert.is.not("123", 123);
  assert.is.not([], []);
  check.throws(() => assert.is(NaN, NaN), assert.Assertion);
  check.throws(() => assert.is({}, {}), assert.Assertion);
});

test("equal compares nested values", () => {
  assert.equal([1, { foo: true }], [1, { foo: true }]);
  assert.equal(new Date(0), new Date(0));
  assert.equal([NaN], [NaN]);
  assert.equal(
    new Map([[{ key: 1 }, new Set([1, 2])]]),
    new Map([[{ key: 1 }, new Set([2, 1])]]),
  );
  assert.not.equal(new Map([[1, undefined]]), new Map([[2, undefined]]));
  assert.not.equal(INPUT, EXPECT);
  assert.not.equal(123, "123");
  assert.not.equal([1, 2], [2, 1]);
  assert.not.equal(Object.create(null), {});
  assert.not.equal(new Date(0), new Date(1));
  assert.not.equal(/hello/, /world/);
  assert.not.equal(new Error("a"), new Error("b"));
  for (let value of [123, null, "hello", true, [1, 2], INPUT]) {
    check.throws(() => assert.not.equal(value, value), assert.Assertion);
  }
});

test("cyclic values compare without recursion errors", () => {
  let a: Record<string, unknown> = {},
    b: Record<string, unknown> = {};
  a.next = b;
  b.next = a;
  assert.equal(a, b);
  check.throws(() => assert.not.equal(a, b), assert.Assertion);
  a.label = "foo";
  assert.not.equal(a, b);
  check.throws(() => assert.equal(a, b), {
    name: "Assertion",
    details: /Circular/,
  });
});

test("diffs don't mask assertion failures", () => {
  for (let [a, b] of [
    [1, Symbol("x")],
    [Symbol(), /x/],
    [[null], [1]],
    [null, []],
    [undefined, {}],
    [{ hasOwnProperty: 42 }, { hasOwnProperty: 43 }],
  ]) {
    check.throws(() => assert.equal(a, b), assert.Assertion);
  }
});

test("type includes every typeof result", () => {
  assert.type(42n, "bigint");
  assert.type(Symbol(), "symbol");
  assert.type(null, "object");
  assert.type(1, "number");
  assert.type(assert.is, "function");
  assert.type("", "string");
  assert.type(true, "boolean");
  assert.type(undefined, "undefined");
  assert.not.type(1, "symbol");
  assert.not.type("foo", "bigint");
});

test("instance checks the prototype chain", () => {
  assert.instance(new TypeError(), Error);
  assert.instance(new Date(), Date);
  assert.instance(/a/, RegExp);
  assert.instance([], Array);
  assert.not.instance("foo", String);
});

test("match accepts strings and doesn't consume a global regexp", () => {
  let pattern = /test/g;
  assert.match("testing", "test");
  assert.match("testing", pattern);
  assert.match("testing", pattern);
  assert.not.match("testing", /abc/);
  assert.not.match("testing", "TEST");
  check.equal(pattern.lastIndex, 0);
});

for (let name of ["fixture", "snapshot"] as const) {
  test(`${name} dedents and handles Windows line endings`, () => {
    assert[name]("   abc\r\n     def", "abc\n  def");
    assert[name]("\ta\n\n\tb", "a\n\nb");
    assert[name](" a\n".repeat(150000), "a\n".repeat(150000));
    assert.not[name]("foo", "foo\n");
    check.throws(
      () => assert.not[name]("   abc\r\n", "abc\n"),
      assert.Assertion,
    );
    check.throws(() => assert[name]("foo\n", "foo"), {
      details: name === "fixture" ? /L1 .*foo↵/ : /foo↵/,
    });
  });
}

const THROW = () => {
  throw new Error("actual message");
};

describe("throws", () => {
  test("no throw fails, even with a matching expectation", () => {
    check.throws(() => assert.throws(() => 1, /Expected/), assert.Assertion);
    check.throws(
      () =>
        assert.throws(
          () => 1,
          () => true,
        ),
      assert.Assertion,
    );
    check.throws(() => assert.throws(() => 1, "custom"), { message: "custom" });
    assert.not.throws(() => 1);
  });

  test("supports a matcher and a separate failure message", () => {
    assert.throws(THROW, "custom failure");
    assert.throws(THROW, "actual", "custom failure");
    assert.not.throws(THROW, "different", "custom failure");
    check.throws(() => assert.throws(THROW, "different", "custom"), {
      message: "custom",
      details: /actual message/,
    });
    check.throws(() => assert.not.throws(THROW, "actual", "custom"), {
      message: "custom",
    });
    check.throws(() => assert.not.throws(THROW, "custom"), {
      message: "custom",
    });
  });

  test("supports patterns, predicates and arbitrary throws", () => {
    assert.throws(THROW);
    assert.throws(THROW, /actual/);
    assert.throws(THROW, (error) => error instanceof Error);
    assert.throws(
      () => assert.unreachable(),
      (error) => error instanceof assert.Assertion,
    );
    assert.throws(
      () => {
        throw null;
      },
      (error) => error === null,
    );
    assert.throws(() => {
      throw undefined;
    });
    assert.throws(() => {
      throw "foo";
    }, /foo/);
    assert.throws(() => {
      throw Object.create(null);
    });
    assert.not.throws(THROW, /different/);
    assert.not.throws(THROW, (error) => error instanceof SyntaxError);
    check.throws(() => assert.throws(THROW, /different/), {
      details: /actual message/,
    });
    check.throws(() => assert.throws(THROW, () => false), assert.Assertion);
    check.throws(() => assert.not.throws(THROW, () => true), assert.Assertion);
    check.throws(() => assert.not.throws(THROW, /actual/), assert.Assertion);
    check.throws(
      () =>
        assert.throws(THROW, () => {
          throw Error("predicate");
        }),
      /predicate/,
    );
  });
});

describe("rejects", () => {
  test("accepts promises and async functions", async () => {
    await assert.rejects(Promise.reject(undefined));
    await assert.rejects(async () => THROW(), /actual/);
    await assert.rejects(Promise.reject(null), (value) => value === null);
    await assert.rejects(Promise.reject("hello"), "hell", "custom");
    await assert.not.rejects(Promise.resolve());
    await assert.not.rejects(async () => THROW(), /different/);
    await assert.not.rejects(Promise.reject("abc"), (e) => e === 1);
  });

  test("reports unexpected resolutions and rejections", async () => {
    await check.rejects(assert.rejects(Promise.resolve()), {
      operator: "rejects",
    });
    await check.rejects(
      assert.rejects(async () => THROW(), /wrong/),
      { details: /actual message/ },
    );
    await check.rejects(assert.not.rejects(Promise.reject("oops")), {
      operator: "not.rejects",
    });
    await check.rejects(
      assert.not.rejects(async () => THROW(), "actual", "custom"),
      { message: "custom" },
    );
    await check.rejects(
      assert.not.rejects(Promise.reject(1), () => true),
      assert.Assertion,
    );
  });
});

test("equal considers enumerable symbol keys and object prototypes", () => {
  let key = Symbol("key");
  let value = { [key]: 1 };
  assert.equal(value, { [key]: 1 });
  assert.not.equal(value, { [key]: 2 });
  assert.not.equal({ value }, { value: {} });
  assert.not.equal(
    { __proto__: null, constructor: "plain" },
    { constructor: "plain" },
  );
  assert.equal(Object.freeze({ x: 1 }), { x: 1 });
  assert.equal(Object.defineProperty({}, key, { value: 1 }), {});
  check.throws(() => assert.equal(value, { [key]: 2 }), {
    details: /Symbol\(key\)/,
  });
});

test("a failed diff cannot replace the assertion", () => {
  let invalid = {
    get value(): number {
      throw Error("cannot read");
    },
  };
  check.throws(() => assert.is(invalid, { value: 2 }), {
    name: "Assertion",
    details: /cannot read/,
  });
});
